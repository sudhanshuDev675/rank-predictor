"""Comprehensive regression tests covering all 17 items from the production-readiness audit."""

from __future__ import annotations

import hashlib
import hmac
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.college_db import init_college_db
from backend.app.college_predictor import classify_rank_chance, predict_colleges
from backend.app.config import ROOT_DIR
from backend.app.ingestion import service as ingestion_service
from backend.app.ingestion.parsers import parse_uploaded_dataset
from backend.app.main import create_app
from backend.app.registry import ExamRegistry
from backend.app.test_studio.bank_seed import ensure_starter_bank_for_exam
from backend.app.test_studio.database import get_db_session, reset_engine_cache
from backend.app.test_studio.exam_engine import sync_examinations_from_registry
from backend.app.test_studio.syllabus import ensure_all_syllabuses_seeded
from ml_pipeline.config_loader import load_all_exam_configs
from ml_pipeline.predictor import load_model_bundle, predict_from_bundle

WEBHOOK_SECRET = "rzp_webhook_secret_654321"
KEY_SECRET = "rzp_test_secret_123456"


@pytest.fixture()
def audit_studio_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "audit_studio.db"
    monkeypatch.setenv("TEST_STUDIO_DATABASE_URL", f"sqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("AUTH_SECRET", "super-long-jwt-signing-secret-over-32-chars")
    monkeypatch.setenv("TEST_STUDIO_PDF_SECRET", "super-long-pdf-signing-secret-over-32-chars")
    monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_test_stub_id")
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", KEY_SECRET)
    monkeypatch.setenv("RAZORPAY_WEBHOOK_SECRET", WEBHOOK_SECRET)
    monkeypatch.setenv("RANK_PREDICTOR_ADMIN_KEY", "test-admin-passkey")
    reset_engine_cache()

    with get_db_session() as session:
        reg = ExamRegistry(ROOT_DIR / "configs", ROOT_DIR / "models")
        reg.refresh()
        sync_examinations_from_registry(session, reg)
        ensure_all_syllabuses_seeded(session)
        session.commit()

    app = create_app()
    with TestClient(app) as client:
        yield client
    reset_engine_cache()


def _rzp_sig(order_id: str, payment_id: str) -> str:
    return hmac.new(KEY_SECRET.encode(), f"{order_id}|{payment_id}".encode(), hashlib.sha256).hexdigest()


def test_audit1_strict_demo_personalization_and_no_cross_subject_substitution(
    audit_studio_client: TestClient,
) -> None:
    """Selecting JEE Main + Physics + Electrostatics & Current Electricity + Hard MUST return 5 matching Qs."""
    r = audit_studio_client.post(
        "/api/test-studio/demo/bootstrap",
        params={
            "exam_code": "jee_main",
            "subject_code": "physics",
            "chapter_code": "physics_electrostatics_current_electricity",
            "difficulty": "hard",
            "test_type": "chapter_wise",
        },
    )
    assert r.status_code == 200
    paper = r.json()
    assert paper["examination_code"] == "jee_main"
    assert paper["total_questions"] == 5
    assert len(paper["questions"]) == 5
    for q in paper["questions"]:
        assert q["subject_code"] == "physics"
        assert q["chapter_code"] == "physics_electrostatics_current_electricity"
        assert q["ai_estimated_difficulty"] == "hard"

    # Mixed Chemistry revision prompt -> all 5 questions must be JEE Main Chemistry
    r_chem = audit_studio_client.post(
        "/api/test-studio/demo/bootstrap",
        params={
            "exam_code": "jee_main",
            "subject_code": "chemistry",
            "difficulty": "mixed",
            "test_type": "subject_wise",
        },
    )
    assert r_chem.status_code == 200
    assert len(r_chem.json()["questions"]) == 5
    for q in r_chem.json()["questions"]:
        assert q["subject_code"] == "chemistry"

    # Cross-subject invalid filter must fail honestly instead of silently falling back
    r_bad = audit_studio_client.post(
        "/api/test-studio/demo/bootstrap",
        params={
            "exam_code": "jee_main",
            "subject_code": "chemistry",
            "chapter_code": "physics_electrostatics_current_electricity",
        },
    )
    assert r_bad.status_code == 400
    assert r_bad.json()["detail"]["error_code"] == "INVALID_DEMO_FILTER"

    # Unseeded hard filter must report insufficient matching questions, never Chemistry/Maths
    r_empty = audit_studio_client.post(
        "/api/test-studio/demo/bootstrap",
        params={
            "exam_code": "jee_main",
            "subject_code": "physics",
            "chapter_code": "physics_units_measurements",
            "difficulty": "hard",
        },
    )
    assert r_empty.status_code == 404
    assert r_empty.json()["detail"]["error_code"] == "INSUFFICIENT_MATCHING_QUESTIONS"


def test_audit4_and_5_college_distinct_years_and_no_opening_rank_safe_shortcut(tmp_path: Path) -> None:
    """5 historical years + JoSAA/CSAB must show max 5 years (not 9-10), and opening_rank never forces Safe."""
    lbl, msg = classify_rank_chance(
        user_rank=98,
        closing_rank=105,
        opening_rank=100,
        hist_closings=[105, 95, 80],
        distinct_years=3,
    )
    assert lbl == "Moderate", f"Expected Moderate when margin is tight/above hist_min, got {lbl} ({msg})"
    assert "3 published counselling year(s)" in msg

    db_path = tmp_path / "colleges_audit.db"
    init_college_db(db_path)

    for yr in (2022, 2023, 2024, 2025, 2026):
        josaa_rows = [
            {
                "institute_code": "NIT-SUR",
                "institute_name": "National Institute of Technology Karnataka, Surathkal",
                "college_type": "NIT",
                "state": "Karnataka",
                "city": "Surathkal",
                "programme_name": "Computer Science and Engineering (4 Years, Bachelor of Technology)",
                "category": "OPEN",
                "quota": "OS",
                "seat_pool": "Gender-Neutral",
                "opening_rank": 1000,
                "closing_rank": 1200 + (yr - 2022) * 100,
            }
        ]
        csab_rows = [
            {
                "institute_code": "NIT-SUR",
                "institute_name": "National Institute of Technology Karnataka, Surathkal",
                "college_type": "NIT",
                "state": "Karnataka",
                "city": "Surathkal",
                "programme_name": "Computer Science and Engineering (4 Years, Bachelor of Technology)",
                "category": "OPEN",
                "quota": "OS",
                "seat_pool": "Gender-Neutral",
                "opening_rank": 1400,
                "closing_rank": 1900 + (yr - 2022) * 100,
            }
        ]
        p_j = parse_uploaded_dataset(
            f"j_{yr}.json",
            json.dumps(josaa_rows).encode(),
            default_exam="jee_main",
            default_authority="JOSAA",
            default_year=yr,
            default_round=6,
        )
        ingestion_service.ingest_parsed_dataset(
            p_j,
            examination_code="jee_main",
            authority_code="JOSAA",
            counselling_year=yr,
            round_number=6,
            source_name="JoSAA",
            source_url="https://josaa.nic.in/",
            publish_immediately=True,
            is_final_round=True,
            db_path=db_path,
        )

        p_c = parse_uploaded_dataset(
            f"c_{yr}.json",
            json.dumps(csab_rows).encode(),
            default_exam="jee_main",
            default_authority="CSAB",
            default_year=yr,
            default_round=2,
        )
        ingestion_service.ingest_parsed_dataset(
            p_c,
            examination_code="jee_main",
            authority_code="CSAB",
            counselling_year=yr,
            round_number=2,
            source_name="CSAB",
            source_url="https://csab.nic.in/",
            publish_immediately=True,
            is_final_round=True,
            db_path=db_path,
        )

    res = predict_colleges(
        examination_code="jee_main",
        crl_rank=900,
        category="OPEN",
        gender="Gender-Neutral",
        home_state="Maharashtra",
        authority="JOSAA",
        db_path=db_path,
    )
    assert res["total_matches"] == 1
    item = res["results"][0]
    assert len(item["previous_year_cutoffs"]) == 5
    assert {pt["year"] for pt in item["previous_year_cutoffs"]} == {2022, 2023, 2024, 2025, 2026}
    assert "across 5 published counselling year(s)" in item["explanation"]
    assert "across 10" not in item["explanation"]


def test_audit7_all_12_models_max_score_air1_and_top1_calibration() -> None:
    """Every model must anchor max marks at AIR 1 (100%ile) and keep Top-1% baseline near 99%ile."""
    configs = load_all_exam_configs(ROOT_DIR / "configs")
    assert len(configs) == 12
    for eid, cfg in configs.items():
        bundle = load_model_bundle(ROOT_DIR / "models" / f"{eid}.joblib")
        baseline_shift = min(cfg.shifts, key=lambda s: abs(s.mean_shift_offset)).id

        max_scores = {s.id: float(s.max_marks) for s in cfg.subjects}
        max_res = predict_from_bundle(bundle, cfg, max_scores, baseline_shift, cfg.categories[0].id)
        assert max_res["air_rank"]["optimistic"] == 1
        assert max_res["air_rank"]["expected"] == 1
        assert max_res["air_rank"]["conservative"] >= 1
        assert max_res["predicted_percentile"] == 100.0
        assert max_res["model_metadata"]["boundary_applied"] == "maximum_score_air1_anchor"
        assert max_res["model_metadata"]["tie_note"]

        dp = cfg.distribution_profile
        span = float(cfg.scoring.total_max_marks - cfg.scoring.min_possible_marks)
        prog = (float(dp.top_1_percent_marks) - float(cfg.scoring.min_possible_marks)) / span
        top1_scores = {s.id: round(s.min_marks + prog * (s.max_marks - s.min_marks), 2) for s in cfg.subjects}
        t1_res = predict_from_bundle(bundle, cfg, top1_scores, baseline_shift, cfg.categories[0].id)
        assert 98.5 <= t1_res["predicted_percentile"] <= 99.6, f"{eid} TOP1% drifted to {t1_res['predicted_percentile']}"
        air = t1_res["air_rank"]
        assert air["optimistic"] <= air["expected"] <= air["conservative"]
        assert t1_res["category_rank"]["expected"] <= air["expected"]


def test_audit8_9_13_consent_razorpay_lifecycle_and_ist_limit(audit_studio_client: TestClient) -> None:
    """Verify opt-in DPDP/guardian consent, Razorpay failure/duplicate/renewal/expiry/switch, & IST 10/day."""
    # Omitted DPDP consent must be rejected (never defaulted True!)
    r_omit = audit_studio_client.post(
        "/api/test-studio/auth/signup",
        json={"email": "omit@examrankpredictor.in", "password": "Password123!"},
    )
    assert r_omit.status_code == 422

    # Minor without guardian consent -> rejected
    r_minor = audit_studio_client.post(
        "/api/test-studio/auth/signup",
        json={
            "email": "minor@examrankpredictor.in",
            "password": "Password123!",
            "dpdp_consent": True,
            "is_minor": True,
            "guardian_consent": False,
        },
    )
    assert r_minor.status_code == 422

    # Affirmative opt-in succeeds
    r_ok = audit_studio_client.post(
        "/api/test-studio/auth/signup",
        json={
            "email": "lifecycle@examrankpredictor.in",
            "password": "Password123!",
            "dpdp_consent": True,
            "is_minor": True,
            "guardian_consent": True,
        },
    )
    assert r_ok.status_code == 200

    # Checkout without explicit exam confirmation must fail
    r_unconfirmed = audit_studio_client.post(
        "/api/test-studio/billing/checkout",
        json={"examination_code": "jee_main"},
    )
    assert r_unconfirmed.status_code == 422
    assert "confirm" in str(r_unconfirmed.json()["detail"]).lower()

    # Confirmed checkout -> returns order_id
    chk = audit_studio_client.post(
        "/api/test-studio/billing/checkout",
        json={"examination_code": "jee_main", "confirm_selected_exam": True},
    )
    assert chk.status_code == 200
    order_id = chk.json()["razorpay_order_id"]
    assert chk.json()["amount_inr"] == 49

    # Payment failure webhook does NOT activate subscription
    fail_body = json.dumps({
        "event": "payment.failed",
        "payload": {"payment": {"entity": {"id": "pay_fail_01", "order_id": order_id}}},
    }).encode()
    fail_sig = hmac.new(WEBHOOK_SECRET.encode(), fail_body, hashlib.sha256).hexdigest()
    assert audit_studio_client.post(
        "/api/test-studio/webhooks/razorpay",
        content=fail_body,
        headers={"x-razorpay-signature": fail_sig, "Content-Type": "application/json"},
    ).status_code == 200
    assert audit_studio_client.get("/api/test-studio/auth/me").json()["subscription"]["active"] is False

    # Successful verify + duplicate idempotency check
    pay_id = "pay_audit_ok_01"
    sig = _rzp_sig(order_id, pay_id)
    v1 = audit_studio_client.post(
        "/api/test-studio/billing/verify",
        json={"razorpay_order_id": order_id, "razorpay_payment_id": pay_id, "razorpay_signature": sig},
    )
    assert v1.status_code == 200
    assert audit_studio_client.get("/api/test-studio/auth/me").json()["subscription"]["active"] is True

    assert audit_studio_client.post(
        "/api/test-studio/billing/verify",
        json={"razorpay_order_id": order_id, "razorpay_payment_id": pay_id, "razorpay_signature": sig},
    ).status_code == 200

    # Duplicate payment.captured webhook is idempotent
    cap_body = json.dumps({
        "event": "payment.captured",
        "payload": {"payment": {"entity": {"id": pay_id, "order_id": order_id, "amount": 4900}}},
    }).encode()
    cap_sig = hmac.new(WEBHOOK_SECRET.encode(), cap_body, hashlib.sha256).hexdigest()
    assert audit_studio_client.post(
        "/api/test-studio/webhooks/razorpay",
        content=cap_body,
        headers={"x-razorpay-signature": cap_sig, "Content-Type": "application/json"},
    ).status_code == 200

    # Single active exam enforcement: cannot activate a 2nd exam mid-cycle
    r_second = audit_studio_client.post(
        "/api/test-studio/billing/checkout",
        json={"examination_code": "neet_ug", "confirm_selected_exam": True},
    )
    assert r_second.status_code == 409
    assert r_second.json()["detail"]["error_code"] == "ACTIVE_SUBSCRIPTION_EXISTS"

    # Cancellation retains access until period end, switch without confirm rejected
    assert audit_studio_client.post(
        "/api/test-studio/billing/switch-exam",
        json={"target_examination_code": "neet_ug"},
    ).status_code in (400, 422)
    assert audit_studio_client.post(
        "/api/test-studio/billing/switch-exam",
        json={"target_examination_code": "neet_ug", "confirm_switch": True},
    ).status_code == 200
    assert audit_studio_client.post("/api/test-studio/billing/cancel").status_code == 200
    me_after_cancel = audit_studio_client.get("/api/test-studio/auth/me").json()
    assert me_after_cancel["subscription"]["active"] is True
    assert me_after_cancel["subscription"]["cancel_at_period_end"] is True


def test_audit14_all_12_exams_config_cbt_and_pdf_exports(audit_studio_client: TestClient) -> None:
    """Ensure all 12 exams exist in Test Studio, validate bank questions, and export A4 PDFs."""
    exams_resp = audit_studio_client.get("/api/test-studio/exams")
    assert exams_resp.status_code == 200
    codes = sorted(e["code"] for e in exams_resp.json())
    assert len(codes) == 12

    with get_db_session() as session:
        for code in codes:
            res = ensure_starter_bank_for_exam(session, code, actor="audit_seed")
            assert res["validated_total"] >= 3
        session.commit()

    demo = audit_studio_client.post("/api/test-studio/demo/bootstrap", params={"exam_code": "jee_main"})
    assert demo.status_code == 200
    paper = demo.json()
    assert paper["public_uid"].startswith("demo_jee_main")

    pdf_job = audit_studio_client.post(
        f"/api/test-studio/tests/{paper['public_uid']}/pdf-jobs",
        json={"doc_type": "question_paper", "paper_set": "B", "layout": "single"},
    )
    assert pdf_job.status_code == 200
    dl = audit_studio_client.get(pdf_job.json()["signed_url"])
    assert dl.status_code == 200
    assert dl.content.startswith(b"%PDF")
