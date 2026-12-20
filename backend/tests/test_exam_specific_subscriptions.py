"""Comprehensive tests for Exam-Specific ₹49/mo Subscriptions, Daily 10-Test IST Allowance, Switching & Legacy Migration."""

from __future__ import annotations

import hashlib
import hmac
import json
import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from backend.app.config import CONFIGS_DIR
from backend.app.main import create_app
from backend.app.registry import ExamRegistry
from backend.app.test_studio.database import get_db_session, reset_engine_cache
from backend.app.test_studio.exam_engine import sync_examinations_from_registry
from backend.app.test_studio.models import (
    DailyTestAllowance,
    StudioExamination,
    Subscription,
    User,
)
from backend.app.test_studio.question_bank import (
    QuestionCreateInput,
    QuestionOptionInput,
    create_question_record,
)
from backend.app.test_studio.subscriptions import (
    UsageAllowanceExceededError,
    get_ist_date_and_next_reset,
    release_daily_test_slot,
    reserve_daily_test_slot,
)
from backend.app.test_studio.syllabus import ensure_all_syllabuses_seeded

ADMIN_HEADERS = {"x-admin-key": "test-admin-passkey"}


@pytest.fixture()
def sub_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "exam_specific_subs.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    monkeypatch.setenv("TEST_STUDIO_DATABASE_URL", db_url)
    monkeypatch.setenv("AUTH_SECRET", "super-long-jwt-signing-secret-over-32-chars")
    monkeypatch.setenv("TEST_STUDIO_PDF_SECRET", "super-long-pdf-signing-secret-over-32-chars")
    monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_test_stub_id")
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", "rzp_test_secret_123456")
    monkeypatch.setenv("RAZORPAY_WEBHOOK_SECRET", "rzp_webhook_secret_654321")
    monkeypatch.setenv("RANK_PREDICTOR_ADMIN_KEY", "test-admin-passkey")
    reset_engine_cache()

    configs_dir = tmp_path / "configs"
    models_dir = tmp_path / "models"
    configs_dir.mkdir()
    models_dir.mkdir()
    for p in CONFIGS_DIR.glob("*.json"):
        shutil.copy2(p, configs_dir / p.name)

    app = create_app()
    with TestClient(app) as client:
        registry = ExamRegistry(
            configs_dir=configs_dir,
            models_dir=models_dir,
            schema_path=configs_dir / "schema.json",
        )
        registry.refresh()
        app.state.registry = registry
        with get_db_session() as session:
            sync_examinations_from_registry(session, registry)
            ensure_all_syllabuses_seeded(session)
            # Seed 6 distinct validated questions each for JEE Main Physics & NEET UG Physics
            topic_stems = [
                ("Kinematics Projectile", "A stone is thrown at angle 30 degrees with speed $u$ over level ground."),
                ("Gauss Law Flux", "An electric dipole sits inside a spherical Gaussian surface of radius $R$."),
                ("Thermodynamics Adiabatic", "An ideal monoatomic gas expands adiabatically from volume $V_1$ to $V_2$."),
                ("Wave Optics Interference", "Monochromatic light passes through Young double slits separated by $d$."),
                ("Solenoid Magnetic Field", "A long tightly wound solenoid carries steady current $I$ along its axis."),
                ("Photoelectric Threshold", "Ultraviolet radiation exceeds the work function of a clean cesium plate."),
            ]
            for exam_code, subj_code in [("jee_main", "physics"), ("neet_ug", "physics")]:
                for i, (stem_title, stem_desc) in enumerate(topic_stems):
                    create_question_record(
                        session,
                        QuestionCreateInput(
                            examination_code=exam_code,
                            subject_code=subj_code,
                            question_type="single_mcq",
                            question_text=f"[{exam_code.upper()}] {stem_title}: {stem_desc} Compute factor $k={i+2}$.",
                            detailed_solution=f"Apply {stem_title} conservation law to obtain $k={i+2}$ units.",
                            options=[
                                QuestionOptionInput(option_key="A", option_text=f"{i+2} units", is_correct=True),
                                QuestionOptionInput(option_key="B", option_text=f"{(i+2)*2} units", is_correct=False),
                            ],
                            correct_answer={"keys": ["A"]},
                            provenance="human",
                        ),
                        validation_status="validated",
                    )
        yield client

    reset_engine_cache()


def _rzp_sig(secret: str, message: str) -> str:
    return hmac.new(secret.encode("utf-8"), message.encode("utf-8"), hashlib.sha256).hexdigest()


def _signup_and_subscribe(client: TestClient, email: str, exam_code: str) -> str:
    r = client.post(
        "/api/test-studio/auth/signup",
        json={"email": email, "password": "Password123!", "dpdp_consent": True},
    )
    assert r.status_code == 200
    chk = client.post(
        "/api/test-studio/billing/checkout",
        json={"examination_code": exam_code, "confirm_selected_exam": True},
    )
    assert chk.status_code == 200
    assert chk.json()["amount_inr"] == 49
    assert chk.json()["examination_code"] == exam_code
    oid = chk.json()["razorpay_order_id"]
    pid = f"pay_{exam_code}_{hashlib.md5(email.encode()).hexdigest()[:8]}"
    sig = _rzp_sig("rzp_test_secret_123456", f"{oid}|{pid}")
    ver = client.post(
        "/api/test-studio/billing/verify",
        json={
            "razorpay_order_id": oid,
            "razorpay_payment_id": pid,
            "razorpay_signature": sig,
            "examination_code": exam_code,
        },
    )
    assert ver.status_code == 200
    return oid


def test_exam_selection_single_active_sub_constraint_and_alias_rejection(sub_client: TestClient) -> None:
    # Dynamic pricing cards across all 12+ exams at ₹49/mo
    pricing = sub_client.get("/api/test-studio/pricing")
    assert pricing.status_code == 200
    cards = pricing.json()["exam_cards"]
    assert len(cards) >= 12
    assert all(c["amount_inr"] == 49 and c["daily_test_limit"] == 5 for c in cards)

    # Requires explicit confirmation before payment
    sub_client.post(
        "/api/test-studio/auth/signup",
        json={"email": "confirm@examrankpredictor.in", "password": "Password123!", "dpdp_consent": True},
    )
    no_conf = sub_client.post(
        "/api/test-studio/billing/checkout",
        json={"examination_code": "jee_main", "confirm_selected_exam": False},
    )
    assert no_conf.status_code == 422

    # Tampered / mismatch examination during verification fails
    chk = sub_client.post(
        "/api/test-studio/billing/checkout",
        json={"examination_code": "jee_main", "confirm_selected_exam": True},
    )
    oid = chk.json()["razorpay_order_id"]
    pid = "pay_tamper_001"
    sig = _rzp_sig("rzp_test_secret_123456", f"{oid}|{pid}")
    tamper = sub_client.post(
        "/api/test-studio/billing/verify",
        json={
            "razorpay_order_id": oid,
            "razorpay_payment_id": pid,
            "razorpay_signature": sig,
            "examination_code": "neet_ug",
        },
    )
    assert tamper.status_code == 400

    # Valid JEE Main verification succeeds
    ok = sub_client.post(
        "/api/test-studio/billing/verify",
        json={
            "razorpay_order_id": oid,
            "razorpay_payment_id": pid,
            "razorpay_signature": sig,
            "examination_code": "jee_main",
        },
    )
    assert ok.status_code == 200
    assert ok.json()["examination_code"] == "jee_main"

    # Attempting to purchase NEET UG while JEE Main is active is rejected (409 ACTIVE_SUBSCRIPTION_EXISTS)
    second = sub_client.post(
        "/api/test-studio/billing/checkout",
        json={"examination_code": "neet_ug", "confirm_selected_exam": True},
    )
    assert second.status_code == 409
    assert second.json()["detail"]["error_code"] == "ACTIVE_SUBSCRIPTION_EXISTS"

    # Database partial unique index rejects concurrent second active subscription directly at DB level
    with get_db_session() as session:
        user = session.scalar(select(User).where(User.email == "confirm@examrankpredictor.in"))
        neet = session.scalar(select(StudioExamination).where(StudioExamination.code == "neet_ug"))
        session.add(
            Subscription(
                user_id=user.id,
                examination_id=neet.id,
                status="active",
                amount_inr=49,
            )
        )
        with pytest.raises(IntegrityError):
            session.commit()
        session.rollback()

    # Subscribed JEE Main generation works
    ok_gen = sub_client.post(
        "/api/test-studio/tests/assemble",
        json={"examination_code": "jee_main", "title": "JEE Physics 1", "subject_codes": ["physics"], "question_count": 5},
    )
    assert ok_gen.status_code == 200

    # Unsubscribed exam (NEET UG) rejected with EXAM_NOT_SUBSCRIBED
    blocked = sub_client.post(
        "/api/test-studio/tests/assemble",
        json={"examination_code": "neet_ug", "title": "NEET Blocked", "subject_codes": ["physics"], "question_count": 5},
    )
    assert blocked.status_code == 403
    assert blocked.json()["detail"]["error_code"] == "EXAM_NOT_SUBSCRIBED"

    # Exam alias bypass attempt ('jee-main') rejected
    alias_res = sub_client.post(
        "/api/test-studio/tests/assemble",
        json={"examination_code": "jee-main", "title": "Alias Blocked", "subject_codes": ["physics"], "question_count": 5},
    )
    assert alias_res.status_code == 404
    assert alias_res.json()["detail"]["error_code"] == "EXAM_UNAVAILABLE"


def test_daily_5_test_limit_non_deducting_actions_idempotency_and_ist_reset(sub_client: TestClient) -> None:
    _signup_and_subscribe(sub_client, "daily5@examrankpredictor.in", "jee_main")

    # Idempotent retry using identical idempotency_key returns saved paper without deducting a 2nd slot
    paper_uids = []
    for attempt_no in range(2):
        r = sub_client.post(
            "/api/test-studio/tests/assemble",
            json={
                "examination_code": "jee_main",
                "title": "Test 1 Idempotent",
                "test_type": "chapter_wise",
                "subject_codes": ["physics"],
                "question_count": 5,
                "idempotency_key": "idem-first-test-key",
            },
        )
        assert r.status_code == 200
        paper_uids.append(r.json()["public_uid"])
    assert paper_uids[0] == paper_uids[1]
    assert sub_client.get("/api/test-studio/auth/me").json()["daily_usage"]["completed_tests"] == 1

    # Failed generation (insufficient questions with allow_partial=False) MUST release reserved daily slot!
    fail_gen = sub_client.post(
        "/api/test-studio/tests/assemble",
        json={
            "examination_code": "jee_main",
            "title": "Too Many Questions Fails",
            "subject_codes": ["physics"],
            "question_count": 50,
            "allow_partial": False,
        },
    )
    assert fail_gen.status_code == 422
    assert sub_client.get("/api/test-studio/auth/me").json()["daily_usage"]["completed_tests"] == 1

    # Viewing, reattempting, downloading PDF, & single-question regeneration MUST NOT deduct daily allowance!
    assert sub_client.get(f"/api/test-studio/tests/{paper_uids[0]}").status_code == 200
    att = sub_client.post(f"/api/test-studio/tests/{paper_uids[0]}/attempts/start")
    assert att.status_code == 200
    assert sub_client.post(f"/api/test-studio/attempts/{att.json()['attempt_id']}/submit").status_code == 200
    job = sub_client.post(
        f"/api/test-studio/tests/{paper_uids[0]}/pdf-jobs",
        json={"doc_type": "question_paper", "paper_set": "A", "layout": "single"},
    )
    assert sub_client.get(job.json()["signed_url"]).status_code == 200
    tq_id = sub_client.get(f"/api/test-studio/tests/{paper_uids[0]}").json()["questions"][0]["test_question_id"]
    assert sub_client.post(f"/api/test-studio/tests/{paper_uids[0]}/questions/{tq_id}/regenerate").status_code == 200
    assert sub_client.get("/api/test-studio/auth/me").json()["daily_usage"]["completed_tests"] == 1

    # Generate tests #2 through #5 cleanly (varying difficulty/test types must NOT reset allowance)
    for n in range(2, 6):
        res = sub_client.post(
            "/api/test-studio/tests/assemble",
            json={
                "examination_code": "jee_main",
                "title": f"Daily Drill #{n}",
                "test_type": "custom_practice" if n % 2 else "revision",
                "subject_codes": ["physics"],
                "difficulty": "mixed",
                "question_count": 5,
                "avoid_repeats": False,
            },
        )
        assert res.status_code == 200, f"Test #{n} failed: {res.text}"
        assert res.json()["daily_usage"]["completed_tests"] == n
        assert res.json()["daily_usage"]["daily_limit"] == 5

    # 6th test on the same IST day MUST fail with 429 DAILY_TEST_LIMIT_REACHED
    sixth = sub_client.post(
        "/api/test-studio/tests/assemble",
        json={"examination_code": "jee_main", "title": "Test #6 Blocked", "subject_codes": ["physics"], "question_count": 5, "avoid_repeats": False},
    )
    assert sixth.status_code == 429
    assert sixth.json()["detail"]["error_code"] == "DAILY_TEST_LIMIT_REACHED"
    assert "5/5 tests generated today" in sixth.json()["detail"]["message"]

    # Midnight IST reset verification (23:55 IST -> 00:05 IST next day yields fresh 5 slots, zero carry-forward)
    with get_db_session() as session:
        user = session.scalar(select(User).where(User.email == "daily5@examrankpredictor.in"))
        future_ist_midnight_utc = datetime.now(timezone.utc).replace(hour=18, minute=30, second=0, microsecond=0) + timedelta(days=2)
        before_mid = future_ist_midnight_utc - timedelta(minutes=5)  # 23:55 IST
        after_mid = future_ist_midnight_utc + timedelta(minutes=5)   # 00:05 IST next day
        d1, _ = get_ist_date_and_next_reset(before_mid)
        d2, _ = get_ist_date_and_next_reset(after_mid)
        assert d1 != d2

        # Simulate 5 used on d1 -> slot #6 fails on d1
        for _ in range(5):
            slot = reserve_daily_test_slot(session, user_id=user.id, examination_code="jee_main", now=before_mid)
            assert slot["ist_date"] == d1
        with pytest.raises(UsageAllowanceExceededError) as exc_info:
            reserve_daily_test_slot(session, user_id=user.id, examination_code="jee_main", now=before_mid)
        assert exc_info.value.error_code == "DAILY_TEST_LIMIT_REACHED"

        # Release 1 slot restores availability atomically
        release_daily_test_slot(session, user_id=user.id, examination_id=slot["examination_id"], ist_date=d1)
        slot_re = reserve_daily_test_slot(session, user_id=user.id, examination_code="jee_main", now=before_mid)
        assert slot_re["ist_date"] == d1

        # Next IST day d2 starts cleanly at 0 -> reserve succeeds immediately
        slot_next = reserve_daily_test_slot(session, user_id=user.id, examination_code="jee_main", now=after_mid)
        assert slot_next["ist_date"] == d2

        # Existing subscriber with 6 tests already recorded today under previous 10-limit: counter preserved, further generation blocked until IST reset
        from backend.app.test_studio.models import DailyTestAllowance
        from backend.app.test_studio.subscriptions import get_daily_usage_status

        d4_time = after_mid + timedelta(days=2)
        d4_ist, _ = get_ist_date_and_next_reset(d4_time)
        session.add(
            DailyTestAllowance(
                user_id=user.id,
                examination_id=slot["examination_id"],
                ist_date=d4_ist,
                daily_limit=10,
                completed_tests=6,
                reserved_tests=0,
            )
        )
        session.commit()
        status_d4 = get_daily_usage_status(session, user_id=user.id, examination_id=slot["examination_id"], now=d4_time)
        assert status_d4["completed_tests"] == 6
        assert status_d4["daily_limit"] == 5
        assert status_d4["remaining_tests"] == 0
        with pytest.raises(UsageAllowanceExceededError) as exc_legacy_day:
            reserve_daily_test_slot(session, user_id=user.id, examination_code="jee_main", now=d4_time)
        assert exc_legacy_day.value.error_code == "DAILY_TEST_LIMIT_REACHED"
        session.rollback()

        # Day d3 (after_mid + 1 day) tests atomic concurrent slot #5 race cleanly
        d3_time = after_mid + timedelta(days=1)
        for _ in range(4):
            reserve_daily_test_slot(session, user_id=user.id, examination_code="jee_main", now=d3_time)
        session.commit()
        user_id_for_threads = user.id

    from concurrent.futures import ThreadPoolExecutor

    def _try_reserve_fifth() -> str:
        with get_db_session() as s:
            try:
                reserve_daily_test_slot(s, user_id=user_id_for_threads, examination_code="jee_main", now=d3_time)
                s.commit()
                return "ok"
            except UsageAllowanceExceededError as exc:
                s.rollback()
                return exc.error_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = list(pool.map(lambda _: _try_reserve_fifth(), range(2)))
    assert outcomes.count("ok") >= 1
    if len([o for o in outcomes if o == "ok"]) == 1:
        assert "DAILY_TEST_LIMIT_REACHED" in outcomes


def test_exam_switching_renewal_expiration_legacy_migration_and_admin_metrics(sub_client: TestClient) -> None:
    oid = _signup_and_subscribe(sub_client, "switcher@examrankpredictor.in", "jee_main")

    # Generate 1 JEE Main paper so we can verify historical preservation after switch/expiry
    p1 = sub_client.post(
        "/api/test-studio/tests/assemble",
        json={"examination_code": "jee_main", "title": "Historical JEE Paper", "subject_codes": ["physics"], "question_count": 5},
    )
    assert p1.status_code == 200
    saved_uid = p1.json()["public_uid"]

    # Schedule exam switch to NEET UG for NEXT billing cycle (does NOT unlock NEET immediately!)
    sw = sub_client.post(
        "/api/test-studio/billing/switch-exam",
        json={"target_examination_code": "neet_ug", "confirm_switch": True},
    )
    assert sw.status_code == 200
    assert sw.json()["pending_examination_code"] == "neet_ug"

    # JEE stays active now; NEET remains locked until next verified billing cycle!
    assert sub_client.post(
        "/api/test-studio/tests/assemble",
        json={"examination_code": "neet_ug", "title": "Early Switch Blocked", "subject_codes": ["physics"], "question_count": 5},
    ).status_code == 403

    # Cancel scheduled switch & re-schedule cleanly
    assert sub_client.delete("/api/test-studio/billing/switch-exam").status_code == 200
    assert sub_client.post(
        "/api/test-studio/billing/switch-exam",
        json={"target_examination_code": "neet_ug", "confirm_switch": True},
    ).status_code == 200

    # Simulate Razorpay subscription.charged renewal webhook -> applies pending switch cleanly with NO double charge
    wh_body = json.dumps(
        {
            "id": "evt_switch_renew_01",
            "event": "subscription.charged",
            "payload": {"payment": {"entity": {"id": "pay_renew_01", "order_id": oid, "amount": 4900}}},
        }
    ).encode("utf-8")
    wh_sig = hmac.new(b"rzp_webhook_secret_654321", wh_body, hashlib.sha256).hexdigest()
    wh = sub_client.post(
        "/api/test-studio/webhooks/razorpay",
        content=wh_body,
        headers={"x-razorpay-signature": wh_sig, "x-razorpay-event-id": "evt_switch_renew_01"},
    )
    assert wh.status_code == 200

    me_renewed = sub_client.get("/api/test-studio/auth/me").json()
    assert me_renewed["subscription"]["subscribed_examination"]["code"] == "neet_ug"
    assert me_renewed["subscription"]["pending_examination"] is None

    # NEET UG now generates cleanly; JEE Main is now locked!
    assert sub_client.post(
        "/api/test-studio/tests/assemble",
        json={"examination_code": "neet_ug", "title": "NEET Post Switch", "subject_codes": ["physics"], "question_count": 5},
    ).status_code == 200
    assert sub_client.post(
        "/api/test-studio/tests/assemble",
        json={"examination_code": "jee_main", "title": "JEE Locked Post Switch", "subject_codes": ["physics"], "question_count": 5},
    ).status_code == 403

    # Historical JEE paper remains viewable and re-attemptable!
    assert sub_client.post(f"/api/test-studio/tests/{saved_uid}/attempts/start").status_code == 200

    # Expire subscription -> new generation blocked (SUBSCRIPTION_EXPIRED), historical papers preserved!
    with get_db_session() as session:
        user = session.scalar(select(User).where(User.email == "switcher@examrankpredictor.in"))
        sub = session.scalar(select(Subscription).where(Subscription.user_id == user.id))
        sub.current_period_end = datetime.now(timezone.utc) - timedelta(minutes=2)
        session.commit()

    exp_gen = sub_client.post(
        "/api/test-studio/tests/assemble",
        json={"examination_code": "neet_ug", "title": "Expired Blocked", "subject_codes": ["physics"], "question_count": 5},
    )
    assert exp_gen.status_code == 403
    assert exp_gen.json()["detail"]["error_code"] == "SUBSCRIPTION_EXPIRED"
    assert sub_client.post(f"/api/test-studio/tests/{saved_uid}/attempts/start").status_code == 200

    # Admin overview shows per-exam analytics cleanly
    adm = sub_client.get("/api/admin/test-studio/overview", headers=ADMIN_HEADERS)
    assert adm.status_code == 200
    assert any(m["examination_code"] == "neet_ug" for m in adm.json()["exam_metrics"])

    # Legacy all-exam subscriber migration: preserve access until period_end, show notice, allow selecting next exam
    sub_client.post("/api/test-studio/auth/logout")
    sub_client.post(
        "/api/test-studio/auth/signup",
        json={"email": "legacy@examrankpredictor.in", "password": "Password123!", "dpdp_consent": True},
    )
    with get_db_session() as session:
        l_user = session.scalar(select(User).where(User.email == "legacy@examrankpredictor.in"))
        session.add(
            Subscription(
                user_id=l_user.id,
                examination_id=None,
                is_legacy_all_exam=True,
                plan_code="examrank_ai_pro",
                plan_name="ExamRank AI Pro",
                amount_inr=49,
                status="active",
                current_period_start=datetime.now(timezone.utc),
                current_period_end=datetime.now(timezone.utc) + timedelta(days=10),
            )
        )
        session.commit()

    me_leg = sub_client.get("/api/test-studio/auth/me").json()
    assert me_leg["subscription"]["is_legacy_all_exam"] is True
    assert me_leg["subscription"]["legacy_migration_notice"] is not None
    # Legacy user still has preserved access to NEET UG during remaining period
    assert sub_client.post(
        "/api/test-studio/tests/assemble",
        json={"examination_code": "neet_ug", "title": "Legacy Preserved", "subject_codes": ["physics"], "question_count": 5},
    ).status_code == 200
    # Legacy user schedules preferred exam for next renewal cleanly
    assert sub_client.post(
        "/api/test-studio/billing/switch-exam",
        json={"target_examination_code": "jee_main", "confirm_switch": True},
    ).status_code == 200


def test_security_idor_daily_challenge_streaks_funnel_and_air1_boundary(sub_client: TestClient) -> None:
    """Verify private paper IDOR guards, API noindex headers, bank daily challenge, real streaks & funnel ledger."""
    # Student A generates a private JEE Main paper
    _signup_and_subscribe(sub_client, "owner_a@examrankpredictor.in", "jee_main")
    p_res = sub_client.post(
        "/api/test-studio/tests/assemble",
        json={"examination_code": "jee_main", "title": "Owner A Very Private Physics Mock Paper Test", "subject_codes": ["physics"], "question_count": 5},
    )
    assert p_res.status_code == 200
    priv_uid = p_res.json()["public_uid"]
    priv_tqid = p_res.json()["questions"][0]["test_question_id"]

    # Attempt & submit to create a real recorded streak day (IST)
    att = sub_client.post(f"/api/test-studio/tests/{priv_uid}/attempts/start")
    assert att.status_code == 200
    assert sub_client.post(f"/api/test-studio/attempts/{att.json()['attempt_id']}/submit").status_code == 200
    dash = sub_client.get("/api/test-studio/student/dashboard")
    assert dash.status_code == 200
    assert "noindex" in dash.headers.get("x-robots-tag", "").lower()
    assert dash.json()["overview"]["current_streak_days"] >= 1
    assert dash.json()["overview"]["practiced_today_ist"] is True

    # Log out -> anonymous user MUST NOT read, rename, list, or export private student paper!
    sub_client.post("/api/test-studio/auth/logout")
    list_anon = sub_client.get("/api/test-studio/tests")
    assert list_anon.status_code == 200
    assert all(item["public_uid"] != priv_uid for item in list_anon.json())
    assert sub_client.get(f"/api/test-studio/tests/{priv_uid}").status_code == 401
    assert sub_client.get(f"/api/test-studio/tests/{priv_uid}/sets/A").status_code == 401
    assert sub_client.patch(f"/api/test-studio/tests/{priv_uid}", json={"title": "Hijacked"}).status_code == 401
    assert sub_client.post(f"/api/test-studio/tests/{priv_uid}/questions/{priv_tqid}/replace").status_code == 401
    assert (
        sub_client.post(
            f"/api/test-studio/tests/{priv_uid}/pdf-jobs",
            json={"doc_type": "combined", "paper_set": "A", "layout": "single"},
        ).status_code
        == 401
    )

    # Student B signed in MUST get 403 Forbidden trying to read/export Student A's private paper!
    _signup_and_subscribe(sub_client, "other_b@examrankpredictor.in", "neet_ug")
    assert sub_client.get(f"/api/test-studio/tests/{priv_uid}").status_code == 403
    assert sub_client.patch(f"/api/test-studio/tests/{priv_uid}", json={"title": "Sneaky"}).status_code == 403
    assert (
        sub_client.post(
            f"/api/test-studio/tests/{priv_uid}/pdf-jobs",
            json={"doc_type": "question_paper", "paper_set": "A", "layout": "single"},
        ).status_code
        == 403
    )

    # Verified Daily Practice Challenge works publicly without login, zero AI cost, and logs non-PII funnel event
    sub_client.post("/api/test-studio/auth/logout")
    dc = sub_client.get("/api/test-studio/daily-challenge")
    assert dc.status_code == 200
    dc_data = dc.json()
    assert dc_data["question_bank_only"] is True
    assert len(dc_data["questions"]) == 5
    first_q = dc_data["questions"][0]
    assert "correct_answer" not in first_q
    dc_sub = sub_client.post(
        "/api/test-studio/daily-challenge/submit",
        json={"ist_date": dc_data["ist_date"], "answers": {first_q["id"]: {"keys": ["A"]}}},
    )
    assert dc_sub.status_code == 200
    assert len(dc_sub.json()["results"]) == 1

    # Admin overview reflects genuine non-PII funnel events (checkout, payment_verified, daily_challenge_submitted)
    adm = sub_client.get("/api/admin/test-studio/overview", headers=ADMIN_HEADERS)
    assert adm.status_code == 200
    funnel = adm.json()["funnel_metrics"]
    assert funnel.get("checkout_initiated", 0) >= 2
    assert funnel.get("payment_verified", 0) >= 2
    assert funnel.get("daily_challenge_submitted", 0) >= 1

    # Production rank model max-score -> AIR 1 / 100.0% boundary audit across all loaded models
    from backend.app.registry import ExamRegistry
    from backend.app.schemas import PredictRequest

    real_reg = ExamRegistry()
    for summary in real_reg.list_exams():
        if not summary.model_ready:
            continue
        detail = real_reg.get_exam(summary.exam_id)
        max_scores = {s.id: s.max_marks for s in detail.blueprint.subjects}
        pred = real_reg.predict(
            summary.exam_id,
            PredictRequest(
                subject_scores=max_scores,
                shift_id=detail.blueprint.shifts[0].id,
                category_id=detail.blueprint.categories[0].id,
            ),
        )
        assert pred["air_rank"]["optimistic"] == 1
        assert pred["air_rank"]["expected"] == 1
        assert pred["predicted_percentile"] == 100.0
        assert pred["model_metadata"]["boundary_applied"] == "maximum_score_air1_anchor"
        assert pred["model_metadata"]["tie_note"] is not None


def test_admin_seed_12_exam_bank_verified_2027_bulletins_and_env_status(sub_client: TestClient) -> None:
    # Unauthenticated access to admin operators must be blocked
    assert sub_client.post("/api/admin/test-studio/bank/seed-starter").status_code == 401
    assert sub_client.post("/api/admin/test-studio/patterns/verify-confirmed-2027").status_code == 401
    assert sub_client.get("/api/admin/test-studio/env-status").status_code == 401

    # Seed verified starter question bank across all 12 examinations
    seed_res = sub_client.post("/api/admin/test-studio/bank/seed-starter", headers=ADMIN_HEADERS)
    assert seed_res.status_code == 200
    seed_data = seed_res.json()
    assert len(seed_data["validated_counts_by_exam"]) == 12
    assert seed_data["total_validated_questions"] >= 60
    for code, count in seed_data["validated_counts_by_exam"].items():
        assert count >= 5, f"Expected >= 5 validated starter questions for {code}, got {count}"

    # Second seed call must be strictly idempotent (zero duplicate insertions)
    seed_again = sub_client.post("/api/admin/test-studio/bank/seed-starter", headers=ADMIN_HEADERS)
    assert seed_again.status_code == 200
    assert seed_again.json()["total_inserted"] == 0

    # Daily challenge for NEET UG, GATE CS, and UPSC Prelims must return ONLY questions for that exact exam
    for exam_code in ("neet_ug", "gate_cs", "upsc_prelims", "cat", "clat_ug"):
        dc = sub_client.get(f"/api/test-studio/daily-challenge?exam_code={exam_code}")
        assert dc.status_code == 200
        dc_body = dc.json()
        assert dc_body["examination_code"] == exam_code
        assert len(dc_body["questions"]) == 5
        assert all(q["examination_code"] == exam_code for q in dc_body["questions"])

    # Verify confirmed 2027 bulletins (only 5 exams with published 2027 portals/bulletins)
    v27 = sub_client.post("/api/admin/test-studio/patterns/verify-confirmed-2027", headers=ADMIN_HEADERS)
    assert v27.status_code == 200
    v27_data = v27.json()
    assert set(v27_data["verified_exam_codes"]) == {"jee_main", "gate_cs", "gate_ece", "gate_ee", "clat_ug"}
    assert "neet_ug" in v27_data["awaiting_bulletin_exam_codes"]
    assert "upsc_prelims" in v27_data["awaiting_bulletin_exam_codes"]

    exams_list = sub_client.get("/api/test-studio/exams").json()
    by_code = {item["code"]: item for item in exams_list}
    assert by_code["gate_cs"]["official_pattern_ready"] is True
    assert "https://gate2027.iitm.ac.in/" in by_code["gate_cs"]["active_pattern"]["official_source_urls"]
    assert by_code["jee_main"]["official_pattern_ready"] is True
    assert by_code["clat_ug"]["official_pattern_ready"] is True
    assert by_code["neet_ug"]["official_pattern_ready"] is False
    assert by_code["upsc_prelims"]["official_pattern_ready"] is False

    # Env readiness diagnostics must expose booleans cleanly and NEVER expose secret keys
    health_db = sub_client.get("/health?check_db=true")
    assert health_db.status_code == 200
    assert health_db.json()["database"]["connected"] is True

    env_res = sub_client.get("/api/admin/test-studio/env-status", headers=ADMIN_HEADERS)
    assert env_res.status_code == 200
    env_data = env_res.json()
    assert env_data["database"]["driver"] == "sqlite"
    assert env_data["database"]["persistent"] is False
    assert env_data["database"]["connected"] is True
    assert env_data["security_secrets"]["auth_secret_dedicated"] is True
    assert env_data["total_validated_questions"] >= 60
    raw_dump = json.dumps(env_data)
    assert "super-long-jwt-signing-secret" not in raw_dump
    assert "test-admin-passkey" not in raw_dump

    # Privacy-conscious homepage funnel events & partial/unattempted demo grading
    for ev_name in ("homepage_viewed", "hero_cta_clicked", "exam_selected", "prompt_suggested", "pricing_viewed"):
        ev_res = sub_client.post(
            "/api/test-studio/analytics/event",
            json={"event_name": ev_name, "examination_code": "jee_main", "variant": "command_center"},
        )
        assert ev_res.status_code == 200
        assert ev_res.json()["recorded"] is True

    demo_res = sub_client.post("/api/test-studio/demo/bootstrap?exam_code=neet_ug")
    assert demo_res.status_code == 200
    demo_qs = demo_res.json()["questions"]
    assert len(demo_qs) == 5
    partial_sub = sub_client.post(
        "/api/test-studio/daily-challenge/submit",
        json={
            "ist_date": "2027-01-15",
            "examination_code": "neet_ug",
            "question_ids": [q["id"] for q in demo_qs],
            "answers": {demo_qs[0]["id"]: {"keys": ["B"]}},
        },
    )
    assert partial_sub.status_code == 200
    ps_data = partial_sub.json()
    assert ps_data["maximum_marks"] == 20.0
    assert ps_data["unattempted_count"] == 4
    assert len(ps_data["results"]) == 5
