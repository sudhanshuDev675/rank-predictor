"""Phase 5 tests: Student Auth (Email/Google/Reset/DPDP Delete), Single ₹49 Plan, Razorpay HMAC & Webhooks, Atomic Usage Allowances."""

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

from backend.app.config import CONFIGS_DIR
from backend.app.main import create_app
from backend.app.registry import ExamRegistry
from backend.app.test_studio.database import get_db_session, reset_engine_cache
from backend.app.test_studio.exam_engine import sync_examinations_from_registry
from backend.app.test_studio.models import Payment, Subscription, UsageAllowance, User
from backend.app.test_studio.question_bank import (
    QuestionCreateInput,
    QuestionOptionInput,
    create_question_record,
)
from backend.app.test_studio.subscriptions import (
    UsageAllowanceExceededError,
    finalize_fresh_ai_reservation,
    release_usage_allowance,
    reserve_usage_allowance,
)
from backend.app.test_studio.syllabus import ensure_all_syllabuses_seeded


@pytest.fixture()
def phase5_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "phase5_test_studio.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    monkeypatch.setenv("TEST_STUDIO_DATABASE_URL", db_url)
    monkeypatch.setenv("AUTH_SECRET", "phase5-jwt-secret-key")
    monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_test_stub_key_id")
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", "rzp_test_secret_123456")
    monkeypatch.setenv("RAZORPAY_WEBHOOK_SECRET", "rzp_webhook_secret_654321")
    monkeypatch.setenv("TEST_STUDIO_EXPOSE_RESET_TOKEN", "true")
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
        yield client

    reset_engine_cache()


def _rzp_sig(secret: str, message: str) -> str:
    return hmac.new(secret.encode("utf-8"), message.encode("utf-8"), hashlib.sha256).hexdigest()


def test_pricing_is_strictly_single_49_plan_and_dpdp_auth_lifecycle(
    phase5_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    pricing = phase5_client.get("/api/test-studio/pricing")
    assert pricing.status_code == 200
    plans = pricing.json()["plans"]
    assert len(plans) == 1
    assert plans[0]["plan_code"] == "examrank_ai_pro"
    assert plans[0]["amount_inr"] == 49
    assert plans[0]["currency"] == "INR"
    assert plans[0]["daily_test_limit"] == 10
    assert plans[0]["includes_one_selected_exam_only"] is True
    assert len(pricing.json()["exam_cards"]) >= 12

    # Minor without guardian consent rejected (DPDP privacy protection)
    minor_fail = phase5_client.post(
        "/api/test-studio/auth/signup",
        json={
            "email": "minor@examrankpredictor.in",
            "password": "Password123!",
            "is_minor": True,
            "guardian_consent": False,
        },
    )
    assert minor_fail.status_code == 422

    # Valid signup
    ok_signup = phase5_client.post(
        "/api/test-studio/auth/signup",
        json={
            "email": "aarav@examrankpredictor.in",
            "password": "StrongPassword123!",
            "display_name": "Aarav",
            "preferred_exam_code": "jee_main",
            "dpdp_consent": True,
        },
    )
    assert ok_signup.status_code == 200
    assert ok_signup.json()["subscription"]["active"] is False

    # Unpaid logged-in student CANNOT initiate non-demo test generation (server-side enforcement -> 403)
    blocked_gen = phase5_client.post(
        "/api/test-studio/tests/assemble",
        json={
            "examination_code": "jee_main",
            "title": "Blocked Free Student Paper",
            "subject_codes": ["physics"],
            "question_count": 5,
        },
    )
    assert blocked_gen.status_code == 403

    # Free demo bootstrap stays open
    demo = phase5_client.post("/api/test-studio/demo/bootstrap")
    assert demo.status_code == 200

    # Password reset flow
    reset_req = phase5_client.post(
        "/api/test-studio/auth/password-reset/request",
        json={"email": "aarav@examrankpredictor.in"},
    )
    assert reset_req.status_code == 200
    reset_token = reset_req.json()["dev_reset_token"]
    reset_conf = phase5_client.post(
        "/api/test-studio/auth/password-reset/confirm",
        json={"token": reset_token, "new_password": "NewStrongPassword456!"},
    )
    assert reset_conf.status_code == 200

    # Re-login with new password
    phase5_client.post("/api/test-studio/auth/logout")
    relogin = phase5_client.post(
        "/api/test-studio/auth/login",
        json={"email": "aarav@examrankpredictor.in", "password": "NewStrongPassword456!"},
    )
    assert relogin.status_code == 200

    # Account deletion anonymizes PII & revokes access
    del_res = phase5_client.delete("/api/test-studio/auth/account")
    assert del_res.status_code == 200
    me_after = phase5_client.get("/api/test-studio/auth/me")
    assert me_after.json()["authenticated"] is False

    # Deleted account cannot log back in
    login_deleted = phase5_client.post(
        "/api/test-studio/auth/login",
        json={"email": "aarav@examrankpredictor.in", "password": "NewStrongPassword456!"},
    )
    assert login_deleted.status_code == 401

    # Google OAuth login test (mock remote tokeninfo)
    monkeypatch.setattr(
        "backend.app.routers.test_studio_billing.verify_google_id_token_remote",
        lambda token: {"sub": "google-sub-999", "email": "priya@examrankpredictor.in", "name": "Priya"},
    )
    g_res = phase5_client.post("/api/test-studio/auth/google", json={"id_token": "fake-valid-google-id-token"})
    assert g_res.status_code == 200
    assert g_res.json()["user"]["email"] == "priya@examrankpredictor.in"


def test_razorpay_checkout_signature_webhooks_cancellation_expiry_and_refund(phase5_client: TestClient) -> None:
    # Unauthenticated visitor blocked 401 on non-demo assembly
    anon_res = phase5_client.post(
        "/api/test-studio/tests/assemble",
        json={"examination_code": "jee_main", "title": "Anon Blocked", "question_count": 5},
    )
    assert anon_res.status_code == 401

    # Sign up student
    phase5_client.post(
        "/api/test-studio/auth/signup",
        json={"email": "subscriber@examrankpredictor.in", "password": "Password123!", "dpdp_consent": True},
    )

    # Attempting to checkout any other tier fails
    bad_plan = phase5_client.post(
        "/api/test-studio/billing/checkout",
        json={"examination_code": "jee_main", "confirm_selected_exam": True, "plan_code": "teacher_pro"},
    )
    assert bad_plan.status_code == 422

    # Create ₹49 ExamRank AI Pro checkout bound to JEE Main
    chk = phase5_client.post(
        "/api/test-studio/billing/checkout",
        json={"examination_code": "jee_main", "confirm_selected_exam": True, "plan_code": "examrank_ai_pro"},
    )
    assert chk.status_code == 200
    order_id = chk.json()["razorpay_order_id"]
    assert chk.json()["amount_inr"] == 49
    assert chk.json()["examination_code"] == "jee_main"

    # Forged signature MUST NOT activate subscription
    forged = phase5_client.post(
        "/api/test-studio/billing/verify",
        json={
            "razorpay_order_id": order_id,
            "razorpay_payment_id": "pay_fake_001",
            "razorpay_signature": "forged_signature_should_fail",
        },
    )
    assert forged.status_code == 400
    assert phase5_client.get("/api/test-studio/auth/me").json()["subscription"]["active"] is False

    # Valid Razorpay signature activates subscription + usage allowance
    pay_id = "pay_valid_001"
    sig = _rzp_sig("rzp_test_secret_123456", f"{order_id}|{pay_id}")
    verified = phase5_client.post(
        "/api/test-studio/billing/verify",
        json={
            "razorpay_order_id": order_id,
            "razorpay_payment_id": pay_id,
            "razorpay_signature": sig,
        },
    )
    assert verified.status_code == 200
    assert verified.json()["status"] == "active"

    # Duplicate checkout while already active is blocked with 409 ACTIVE_SUBSCRIPTION_EXISTS
    dup_chk = phase5_client.post(
        "/api/test-studio/billing/checkout",
        json={"examination_code": "neet_ug", "confirm_selected_exam": True, "plan_code": "examrank_ai_pro"},
    )
    assert dup_chk.status_code == 409
    assert dup_chk.json()["detail"]["error_code"] == "ACTIVE_SUBSCRIPTION_EXISTS"

    # Seed 5 validated questions and assemble a non-demo test -> checks reserve & bank_practice usage increment
    with get_db_session() as session:
        for idx in range(5):
            create_question_record(
                session,
                QuestionCreateInput(
                    examination_code="jee_main",
                    subject_code="physics",
                    question_type="numerical",
                    question_text=f"Subscriber Physics Problem {idx}: Compute $(2 + {idx}) * 5$.",
                    detailed_solution=f"Arithmetic gives {(2 + idx) * 5}. Final Answer: {(2 + idx) * 5}",
                    correct_answer={"value": str((2 + idx) * 5)},
                    provenance="human",
                ),
                validation_status="validated",
            )

    asm = phase5_client.post(
        "/api/test-studio/tests/assemble",
        json={
            "examination_code": "jee_main",
            "title": "Subscriber Physics Set",
            "subject_codes": ["physics"],
            "question_types": ["numerical"],
            "question_count": 5,
        },
    )
    assert asm.status_code == 200

    # Failed assembly (e.g. shortfall with allow_partial=False) MUST release reserved bank_practice allowance!
    me_before = phase5_client.get("/api/test-studio/auth/me").json()["usage_allowance"]["bank_practice_remaining"]
    short = phase5_client.post(
        "/api/test-studio/tests/assemble",
        json={
            "examination_code": "jee_main",
            "title": "Shortfall Refund Test",
            "subject_codes": ["physics"],
            "question_types": ["numerical"],
            "question_count": 20,
            "allow_partial": False,
        },
    )
    assert short.status_code == 422
    me_after = phase5_client.get("/api/test-studio/auth/me").json()["usage_allowance"]["bank_practice_remaining"]
    assert me_after == me_before

    # Atomic reserve -> partial finalize -> failure release on usage allowance
    with get_db_session() as session:
        user = session.scalar(select(User).where(User.email == "subscriber@examrankpredictor.in"))
        reserve_usage_allowance(session, user.id, "fresh_ai_questions", 5)
        al = finalize_fresh_ai_reservation(session, user.id, reserved_units=5, succeeded_units=2)
        assert al.fresh_ai_questions_used == 2
        assert al.fresh_ai_questions_reserved == 0

        reserve_usage_allowance(session, user.id, "fresh_ai_questions", 10)
        al2 = release_usage_allowance(session, user.id, "fresh_ai_questions", 10)
        assert al2.fresh_ai_questions_reserved == 0

        # Exceeding AI allowance throws UsageAllowanceExceededError without blocking bank practice
        with pytest.raises(UsageAllowanceExceededError):
            reserve_usage_allowance(session, user.id, "fresh_ai_questions", 500)

    # Cancel subscription -> access MUST remain active until period end
    can = phase5_client.post("/api/test-studio/billing/cancel")
    assert can.status_code == 200
    assert can.json()["cancel_at_period_end"] is True
    assert phase5_client.get("/api/test-studio/auth/me").json()["subscription"]["active"] is True

    # Idempotent Razorpay webhook processing (event replay ignored)
    wh_body = json.dumps(
        {
            "id": "evt_rzp_001",
            "event": "refund.processed",
            "payload": {
                "payment": {"entity": {"id": pay_id, "order_id": order_id}},
                "refund": {"entity": {"id": "rfnd_001", "payment_id": pay_id}},
            },
        }
    ).encode("utf-8")
    wh_sig = hmac.new(b"rzp_webhook_secret_654321", wh_body, hashlib.sha256).hexdigest()

    wh1 = phase5_client.post(
        "/api/test-studio/webhooks/razorpay",
        content=wh_body,
        headers={"x-razorpay-signature": wh_sig, "x-razorpay-event-id": "evt_rzp_001"},
    )
    assert wh1.status_code == 200
    assert wh1.json()["processed"] is True

    wh2 = phase5_client.post(
        "/api/test-studio/webhooks/razorpay",
        content=wh_body,
        headers={"x-razorpay-signature": wh_sig, "x-razorpay-event-id": "evt_rzp_001"},
    )
    assert wh2.status_code == 200
    assert wh2.json()["idempotent_replay"] is True

    # After full refund, subscription expired -> blocked from assembling non-demo tests!
    assert phase5_client.get("/api/test-studio/auth/me").json()["subscription"]["active"] is False
    blocked_expired = phase5_client.post(
        "/api/test-studio/tests/assemble",
        json={"examination_code": "jee_main", "title": "Expired", "subject_codes": ["physics"], "question_count": 5},
    )
    assert blocked_expired.status_code == 403

    # Verify subscription expiration transitions automatically when current_period_end is in the past
    with get_db_session() as session:
        user = session.scalar(select(User).where(User.email == "subscriber@examrankpredictor.in"))
        past_sub = session.scalar(select(Subscription).where(Subscription.user_id == user.id))
        past_sub.status = "active"
        past_sub.current_period_end = datetime.now(timezone.utc) - timedelta(minutes=5)
        session.commit()

    assert phase5_client.get("/api/test-studio/auth/me").json()["subscription"]["active"] is False
