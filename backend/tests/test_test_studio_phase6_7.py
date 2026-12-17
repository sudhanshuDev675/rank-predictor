"""Phase 6 & 7 tests: Online Mock Test Engine, Partial/Negative/Numerical Scoring, Mistake Notebook SM-2, Student & Admin Dashboards, Rank Predictor Bridge."""

from __future__ import annotations

import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from backend.app.config import CONFIGS_DIR, MODELS_DIR
from backend.app.main import create_app
from backend.app.registry import ExamRegistry
from backend.app.test_studio.auth_student import create_student_jwt
from backend.app.test_studio.database import get_db_session, reset_engine_cache
from backend.app.test_studio.exam_engine import sync_examinations_from_registry
from backend.app.test_studio.models import (
    ExaminationPattern,
    StudioExamination,
    Subscription,
    TestAttempt as AttemptRow,
    User,
)
from backend.app.test_studio.question_bank import (
    QuestionCreateInput,
    QuestionOptionInput,
    create_question_record,
)
from backend.app.test_studio.syllabus import ensure_all_syllabuses_seeded

ADMIN_HEADERS = {"x-admin-key": "test-admin-passkey"}


@pytest.fixture()
def phase6_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "phase6_7_test_studio.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    monkeypatch.setenv("TEST_STUDIO_DATABASE_URL", db_url)
    monkeypatch.setenv("AUTH_SECRET", "phase6-7-super-long-jwt-secret-key-at-least-32-chars")
    monkeypatch.setenv("RANK_PREDICTOR_ADMIN_KEY", "test-admin-passkey")
    reset_engine_cache()

    configs_dir = tmp_path / "configs"
    models_dir = tmp_path / "models"
    configs_dir.mkdir()
    models_dir.mkdir()
    for p in CONFIGS_DIR.glob("*.json"):
        shutil.copy2(p, configs_dir / p.name)
    for m in MODELS_DIR.glob("*.joblib"):
        shutil.copy2(m, models_dir / m.name)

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


def _create_pro_student(session, email: str) -> tuple[int, dict[str, str]]:
    exam = session.scalar(select(StudioExamination).where(StudioExamination.code == "jee_main"))
    user = User(email=email, auth_provider="email", role="student", is_active=True)
    session.add(user)
    session.flush()
    now = datetime.now(timezone.utc)
    session.add(
        Subscription(
            user_id=user.id,
            examination_id=exam.id if exam else None,
            plan_code="examrank_ai_pro",
            plan_name="JEE Main AI Pro",
            amount_inr=49,
            currency="INR",
            billing_cycle="monthly",
            status="active",
            current_period_start=now,
            current_period_end=now + timedelta(days=30),
        )
    )
    session.commit()
    return user.id, {"Authorization": f"Bearer {create_student_jwt(user)}"}


def test_mock_test_scoring_partial_marks_mistakes_sm2_and_dashboards(phase6_client: TestClient) -> None:
    with get_db_session() as session:
        _, headers_a = _create_pro_student(session, "mock_a@examrankpredictor.in")
        _, headers_b = _create_pro_student(session, "mock_b@examrankpredictor.in")

        q1 = create_question_record(
            session,
            QuestionCreateInput(
                examination_code="jee_main",
                subject_code="physics",
                question_type="single_mcq",
                question_text="Q1 Kinematics: Acceleration due to gravity near Earth's surface is approximately?",
                detailed_solution="Standard g = 9.8 m/s^2.",
                options=[
                    QuestionOptionInput(option_key="A", option_text="9.8 m/s^2", is_correct=True),
                    QuestionOptionInput(option_key="B", option_text="4.9 m/s^2", is_correct=False),
                ],
                correct_answer={"keys": ["A"]},
                max_marks=4.0,
                negative_marks=1.0,
                provenance="human",
            ),
            validation_status="validated",
        )["id"]

        q2 = create_question_record(
            session,
            QuestionCreateInput(
                examination_code="jee_main",
                subject_code="physics",
                question_type="single_mcq",
                question_text="Q2 Dynamics: Newton's first law defines what physical property?",
                detailed_solution="It defines inertia.",
                options=[
                    QuestionOptionInput(option_key="A", option_text="Impulse", is_correct=False),
                    QuestionOptionInput(option_key="B", option_text="Inertia", is_correct=True),
                ],
                correct_answer={"keys": ["B"]},
                max_marks=4.0,
                negative_marks=1.0,
                provenance="human",
            ),
            validation_status="validated",
        )["id"]

        q3 = create_question_record(
            session,
            QuestionCreateInput(
                examination_code="jee_main",
                subject_code="physics",
                question_type="numerical",
                question_text="Q3 Numerical: Compute $2.5 * 4$ cleanly.",
                detailed_solution="2.5 * 4 = 10.00. Final Answer: 10",
                correct_answer={"value": "10.0", "tolerance": 0.05},
                max_marks=4.0,
                negative_marks=0.0,
                provenance="human",
            ),
            validation_status="validated",
        )["id"]

        q4 = create_question_record(
            session,
            QuestionCreateInput(
                examination_code="jee_main",
                subject_code="physics",
                question_type="multiple_mcq",
                question_text="Q4 Multiple: Which of these are vector quantities?",
                detailed_solution="Velocity and Force are vectors; Mass and Speed are scalars.",
                options=[
                    QuestionOptionInput(option_key="A", option_text="Velocity", is_correct=True),
                    QuestionOptionInput(option_key="B", option_text="Force", is_correct=True),
                    QuestionOptionInput(option_key="C", option_text="Mass", is_correct=False),
                ],
                correct_answer={"keys": ["A", "B"]},
                max_marks=4.0,
                negative_marks=2.0,
                partial_marking_rules={"per_correct_option": 1.0},
                provenance="human",
            ),
            validation_status="validated",
        )["id"]

        q5 = create_question_record(
            session,
            QuestionCreateInput(
                examination_code="jee_main",
                subject_code="physics",
                question_type="tita",
                question_text="Q5 TITA: Type the SI unit symbol of Force (one letter).",
                detailed_solution="Newton is denoted by N.",
                correct_answer={"value": "N", "accepted_values": ["newton"]},
                max_marks=4.0,
                negative_marks=0.0,
                provenance="human",
            ),
            validation_status="validated",
        )["id"]

    # Assemble 5-question paper across mixed types
    asm = phase6_client.post(
        "/api/test-studio/tests/assemble",
        headers=headers_a,
        json={
            "examination_code": "jee_main",
            "title": "Mixed Types Mock Exam",
            "subject_codes": ["physics"],
            "question_types": ["single_mcq", "numerical", "multiple_mcq", "tita"],
            "question_count": 5,
            "duration_minutes": 30,
        },
    )
    assert asm.status_code == 200
    paper_uid = asm.json()["public_uid"]

    # Start attempt -> no answer leaks!
    start = phase6_client.post(f"/api/test-studio/tests/{paper_uid}/attempts/start", headers=headers_a)
    assert start.status_code == 200
    att_id = start.json()["attempt_id"]
    qs = start.json()["paper"]["questions"]
    for item in qs:
        assert "correct_answer" not in item
        assert "detailed_solution" not in item

    # Cross-student privacy check
    snoop = phase6_client.get(f"/api/test-studio/attempts/{att_id}", headers=headers_b)
    assert snoop.status_code == 403

    by_id = {q["id"]: q["test_question_id"] for q in qs}
    # Q1 correct (+4), Q2 incorrect (-1), Q3 numerical within tolerance (+4), Q4 partial (selected A of {A,B} -> +1), Q5 TITA wrong (0)
    answers_to_save = [
        (by_id[q1], {"keys": ["A"]}, False),
        (by_id[q2], {"keys": ["A"]}, True),  # wrong key A -> should enter Mistake Notebook!
        (by_id[q3], {"value": "10.02"}, False),  # within tolerance 0.05 -> +4
        (by_id[q4], {"keys": ["A"]}, False),  # 1 of 2 correct with zero wrong -> +1 partial
        (by_id[q5], {"value": "newton"}, False),  # case-insensitive accepted -> +4
    ]
    for tqid, ans, review in answers_to_save:
        sv = phase6_client.put(
            f"/api/test-studio/attempts/{att_id}/autosave",
            headers=headers_a,
            json={"test_question_id": tqid, "submitted_answer": ans, "is_marked_for_review": review, "time_spent_seconds": 35},
        )
        assert sv.status_code == 200

    # Refresh recovery check: resuming same paper returns in_progress attempt & all 5 saved answers!
    resumed = phase6_client.post(f"/api/test-studio/tests/{paper_uid}/attempts/start", headers=headers_a)
    assert resumed.status_code == 200
    assert resumed.json()["attempt_id"] == att_id
    assert len(resumed.json()["saved_answers"]) == 5

    # Submit attempt -> verify exact deterministic scoring (+4 -1 +4 +1 +4 = 12.0)
    sub = phase6_client.post(f"/api/test-studio/attempts/{att_id}/submit", headers=headers_a)
    assert sub.status_code == 200
    report = sub.json()
    assert report["total_score"] == 12.0
    assert report["correct_count"] == 3  # Q1, Q3, Q5
    assert report["incorrect_count"] == 2  # Q2 wrong (-1), Q4 incomplete (partial +1)
    assert report["partial_marks"] == 1.0
    assert report["negative_marking"] == 1.0
    # Custom practice must NEVER invent predicted official rank
    assert report["predicted_rank_estimate"] is None
    assert "correct_answer" in report["questions"][0]

    # Mistake Notebook captured Q2 & Q4 -> test SM-2 update + tag correction + targeted reattempt paper!
    mistakes = phase6_client.get("/api/test-studio/student/mistakes", headers=headers_a)
    assert mistakes.status_code == 200
    assert len(mistakes.json()) >= 1
    entry_id = mistakes.json()[0]["id"]

    upd = phase6_client.patch(
        f"/api/test-studio/student/mistakes/{entry_id}",
        headers=headers_a,
        json={"notes": "Confused inertia with impulse", "student_corrected_tag": "definition_slip", "sm2_quality": 5},
    )
    assert upd.status_code == 200
    assert upd.json()["interval_days"] == 3
    assert upd.json()["student_corrected_tag"] == "definition_slip"

    # Toggle bookmark
    bm = phase6_client.post(
        f"/api/test-studio/student/bookmarks/{q1}",
        headers=headers_a,
        json={"notes": "Good baseline check"},
    )
    assert bm.status_code == 200
    assert bm.json()["bookmarked"] is True

    # Build targeted Mistake Reattempt Paper
    rev_paper = phase6_client.post(
        "/api/test-studio/student/mistakes/reattempt-paper",
        headers=headers_a,
        json={"examination_code": "jee_main", "limit": 5},
    )
    assert rev_paper.status_code == 200
    assert rev_paper.json()["test_type"] == "weak_chapter"

    # Student Dashboard shows accurate recorded counts & updates profile target rank
    prof = phase6_client.patch(
        "/api/test-studio/student/profile",
        headers=headers_a,
        json={"target_rank": 1500, "preferred_exam_code": "jee_main"},
    )
    assert prof.status_code == 200

    dash = phase6_client.get("/api/test-studio/student/dashboard", headers=headers_a)
    assert dash.status_code == 200
    djson = dash.json()
    assert djson["overview"]["total_tests_attempted"] == 1
    assert djson["overview"]["bookmarks_count"] == 1
    assert djson["profile"]["target_rank"] == 1500

    # Admin Dashboard reflects real recorded MRR (2 active subs * 49 = ₹98) + fair-usage update
    adm = phase6_client.get("/api/admin/test-studio/overview", headers=ADMIN_HEADERS)
    assert adm.status_code == 200
    bm_stats = adm.json()["business_metrics"]
    assert bm_stats["active_paid_subscribers"] == 2
    assert bm_stats["monthly_recurring_revenue_inr"] == 98
    assert bm_stats["data_origin"] == "recorded_database_metrics"


def test_timer_expiry_auto_submits_and_official_full_mock_triggers_rank_bridge(phase6_client: TestClient) -> None:
    with get_db_session() as session:
        uid, headers = _create_pro_student(session, "timer_student@examrankpredictor.in")
        exam = session.scalar(select(StudioExamination).where(StudioExamination.code == "jee_main"))
        pat = session.scalar(select(ExaminationPattern).where(ExaminationPattern.examination_id == exam.id))
        # Seed a clean full-mock-eligible test paper with 1 question directly to verify timer auto-submit + Rank Predictor bridge cleanly
        q_id = create_question_record(
            session,
            QuestionCreateInput(
                examination_code="jee_main",
                subject_code="physics",
                question_type="numerical",
                question_text="Auto-submit numerical test problem: $50 + 50 = ?$",
                detailed_solution="50 + 50 = 100. Final Answer: 100",
                correct_answer={"value": "100"},
                max_marks=4.0,
                negative_marks=0.0,
                provenance="human",
            ),
            validation_status="validated",
        )["id"]

        from backend.app.test_studio.models import TestBlueprint, TestPaper, TestQuestion

        bp = TestBlueprint(
            user_id=uid,
            examination_id=exam.id,
            pattern_id=pat.id,
            title="Full Pattern Mock Simulation",
            test_type="full_mock",
            mode="official_pattern",
            config_json="{}",
        )
        session.add(bp)
        session.flush()
        paper = TestPaper(
            public_uid="mock_official_bridge_01",
            blueprint_id=bp.id,
            user_id=uid,
            examination_id=exam.id,
            title="Full Pattern Mock Simulation",
            mode="official_pattern",
            test_type="full_mock",
            is_demo=False,
            is_official_pattern_eligible=True,
            total_questions=1,
            maximum_marks=4.0,
            duration_minutes=180,
            language="en",
            status="ready",
        )
        session.add(paper)
        session.flush()
        tq = TestQuestion(
            test_paper_id=paper.id,
            question_id=q_id,
            section_name="Physics",
            question_number=1,
            max_marks=4.0,
            negative_marks=0.0,
            display_order=1,
        )
        session.add(tq)
        session.commit()
        tq_id = tq.id

    start = phase6_client.post("/api/test-studio/tests/mock_official_bridge_01/attempts/start", headers=headers)
    assert start.status_code == 200
    att_id = start.json()["attempt_id"]

    phase6_client.put(
        f"/api/test-studio/attempts/{att_id}/autosave",
        headers=headers,
        json={"test_question_id": tq_id, "submitted_answer": {"value": "100"}, "time_spent_seconds": 120},
    )

    # Simulate timer expiration on server
    with get_db_session() as session:
        att = session.get(AttemptRow, att_id)
        att.expires_at = datetime.now(timezone.utc) - timedelta(seconds=5)
        session.commit()

    # Fetching state after expiry auto-submits and triggers official-pattern Rank Predictor bridge!
    polled = phase6_client.get(f"/api/test-studio/attempts/{att_id}", headers=headers)
    assert polled.status_code == 200
    data = polled.json()
    assert data["status"] == "submitted"
    assert data["total_score"] == 4.0
    assert data["predicted_rank_estimate"] is not None
    assert data["predicted_rank_estimate"]["is_indicative_practice_estimate"] is True
    assert data["predicted_rank_estimate"]["expected_rank"] >= 1
