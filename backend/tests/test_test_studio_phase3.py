"""Phase 3 tests: Independent Validation Engine (SymPy, Provenance, Secondary Solver), Defect Reports, and Smart Test Assembly."""

from __future__ import annotations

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
from backend.app.test_studio.ai_generator import BaseLLMProvider, LLMCallResult
from backend.app.test_studio.auth_student import create_student_jwt
from backend.app.test_studio.database import get_db_session, reset_engine_cache
from backend.app.test_studio.exam_engine import sync_examinations_from_registry
from backend.app.test_studio.models import (
    Chapter,
    ExaminationPattern,
    Question,
    QuestionOption,
    StudioExamination,
    Subject,
    Subscription,
    UsageAllowance,
    User,
)
from backend.app.test_studio.question_bank import (
    QuestionCreateInput,
    QuestionGroupInput,
    QuestionOptionInput,
    compute_normalized_text_hash,
    create_question_record,
)
from backend.app.test_studio.syllabus import ensure_all_syllabuses_seeded
from backend.app.test_studio.validator import validate_question

ADMIN_HEADERS = {"x-admin-key": "test-admin-passkey"}


@pytest.fixture()
def phase3_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "phase3_test_studio.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    monkeypatch.setenv("TEST_STUDIO_DATABASE_URL", db_url)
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


class StubSolverProvider(BaseLLMProvider):
    name = "openai"

    def __init__(self, solver_payload: dict) -> None:
        self.solver_payload = solver_payload

    def generate_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        model: str,
        max_tokens: int = 1000,
        timeout_seconds: float = 25.0,
    ) -> LLMCallResult:
        return LLMCallResult(
            provider="openai",
            model=model,
            raw_text=json.dumps(self.solver_payload),
            prompt_tokens=300,
            completion_tokens=150,
            estimated_cost_inr=0.03,
        )


def _seed_question(
    session,
    *,
    exam_code: str = "jee_main",
    subject_code: str = "physics",
    question_type: str = "single_mcq",
    question_text: str,
    detailed_solution: str,
    correct_answer: dict,
    options: list[QuestionOptionInput] | None = None,
    difficulty: str = "medium",
    validation_status: str = "pending",
    source_reference: str | None = None,
    source_dated_at: str | None = None,
    group_id: int | None = None,
    group: QuestionGroupInput | None = None,
) -> dict:
    return create_question_record(
        session,
        QuestionCreateInput(
            examination_code=exam_code,
            subject_code=subject_code,
            question_type=question_type,
            question_text=question_text,
            detailed_solution=detailed_solution,
            options=options or [],
            correct_answer=correct_answer,
            ai_estimated_difficulty=difficulty,
            max_marks=4.0,
            negative_marks=1.0 if question_type != "numerical" else 0.0,
            provenance="human",
            source_reference=source_reference,
            source_dated_at=source_dated_at,
            group_id=group_id,
            group=group,
        ),
        validation_status=validation_status,
        similarity_threshold=0.95,
    )


def test_validation_sympy_pass_and_arithmetic_mismatch_flags_review(phase3_client: TestClient) -> None:
    with get_db_session() as session:
        q_ok = _seed_question(
            session,
            question_type="numerical",
            question_text="A car accelerates uniformly from rest at $4\\,\\text{m/s}^2$ for $5$ seconds. Find final speed in m/s.",
            detailed_solution="Using $v = u + at$, we compute $0 + 4*5 = 20$. Final Answer: 20",
            correct_answer={"value": "20", "tolerance": 0.01},
        )["id"]
        q_bad_math = _seed_question(
            session,
            question_type="numerical",
            question_text="Evaluate the arithmetic expression $25 + 17$ cleanly.",
            detailed_solution="Adding gives $25 + 17 = 52$. Final Answer: 52",
            correct_answer={"value": "52", "tolerance": 0.01},
        )["id"]

    res_ok = phase3_client.post(f"/api/admin/test-studio/questions/{q_ok}/validate", headers=ADMIN_HEADERS)
    assert res_ok.status_code == 200
    assert res_ok.json()["validation_status"] == "validated"

    res_bad = phase3_client.post(f"/api/admin/test-studio/questions/{q_bad_math}/validate", headers=ADMIN_HEADERS)
    assert res_bad.status_code == 200
    assert res_bad.json()["validation_status"] == "flagged_review"


def test_validation_rejects_broken_schema_and_flags_undated_upsc_claim(phase3_client: TestClient) -> None:
    with get_db_session() as session:
        exam = session.scalar(select(StudioExamination).where(StudioExamination.code == "jee_main"))
        subj = session.scalar(select(Subject).where(Subject.examination_id == exam.id, Subject.code == "physics"))
        ch = session.scalar(select(Chapter).where(Chapter.subject_id == subj.id))
        # Direct ORM row simulating an external broken question whose option flags & answer key disagree
        q_broken_row = Question(
            public_uid="q_broken_test_schema",
            examination_id=exam.id,
            subject_id=subj.id,
            chapter_id=ch.id,
            question_type="single_mcq",
            question_text="Which quantity is conserved in an isolated mechanical system without friction?",
            detailed_solution="Total mechanical energy remains conserved.",
            correct_answer_json=json.dumps({"keys": ["A"]}),
            max_marks=4.0,
            negative_marks=1.0,
            provenance="human",
            validation_status="pending",
            normalized_text_hash=compute_normalized_text_hash(
                "Which quantity is conserved in an isolated mechanical system without friction?"
            ),
        )
        session.add(q_broken_row)
        session.flush()
        session.add_all(
            [
                QuestionOption(question_id=q_broken_row.id, option_key="A", option_text="Energy", is_correct=False, display_order=0),
                QuestionOption(question_id=q_broken_row.id, option_key="B", option_text="Velocity", is_correct=True, display_order=1),
            ]
        )
        session.commit()
        q_broken = q_broken_row.id

        q_undated_upsc = _seed_question(
            session,
            exam_code="upsc_prelims",
            subject_code="economy",
            question_type="single_mcq",
            question_text="Consider the following statements regarding the Union Budget 2027 fiscal deficit target.",
            detailed_solution="Statement 1 is correct according to official budget documents.",
            options=[
                QuestionOptionInput(option_key="A", option_text="1 only", is_correct=True),
                QuestionOptionInput(option_key="B", option_text="2 only", is_correct=False),
                QuestionOptionInput(option_key="C", option_text="Both 1 and 2", is_correct=False),
                QuestionOptionInput(option_key="D", option_text="Neither 1 nor 2", is_correct=False),
            ],
            correct_answer={"keys": ["A"]},
            source_reference=None,
            source_dated_at=None,
        )["id"]

    r_broken = phase3_client.post(f"/api/admin/test-studio/questions/{q_broken}/validate", headers=ADMIN_HEADERS)
    assert r_broken.status_code == 200
    assert r_broken.json()["validation_status"] == "rejected"

    r_upsc = phase3_client.post(f"/api/admin/test-studio/questions/{q_undated_upsc}/validate", headers=ADMIN_HEADERS)
    assert r_upsc.status_code == 200
    assert r_upsc.json()["validation_status"] == "flagged_review"


def test_secondary_solver_disagreement_routes_to_review_and_defect_restores_allowance(phase3_client: TestClient) -> None:
    with get_db_session() as session:
        user = User(email="student3@examrankpredictor.in", auth_provider="email", role="student")
        session.add(user)
        session.flush()
        now = datetime.now(timezone.utc)
        allowance = UsageAllowance(
            user_id=user.id,
            period_start=now,
            period_end=now + timedelta(days=30),
            regenerations_limit=20,
        )
        session.add(allowance)
        session.commit()
        user_id = user.id

        q_id = _seed_question(
            session,
            question_type="single_mcq",
            question_text="What is the SI unit of electrical capacitance?",
            detailed_solution="The SI unit of capacitance is Farad (F).",
            options=[
                QuestionOptionInput(option_key="A", option_text="Farad", is_correct=True),
                QuestionOptionInput(option_key="B", option_text="Henry", is_correct=False),
                QuestionOptionInput(option_key="C", option_text="Weber", is_correct=False),
                QuestionOptionInput(option_key="D", option_text="Tesla", is_correct=False),
            ],
            correct_answer={"keys": ["A"]},
        )["id"]

        out = validate_question(
            session,
            q_id,
            secondary_solver=StubSolverProvider({"keys": ["B"], "ambiguous": False, "reason": "Test disagreement"}),
        )
        assert out["validation_status"] == "flagged_review"

    q_res = phase3_client.get("/api/admin/test-studio/review-queue", headers=ADMIN_HEADERS)
    assert q_res.status_code == 200
    assert any(item["id"] == q_id for item in q_res.json()["questions"])

    rev = phase3_client.post(
        f"/api/admin/test-studio/questions/{q_id}/review",
        headers=ADMIN_HEADERS,
        json={"decision": "validated", "notes": "Verified Farad is correct."},
    )
    assert rev.status_code == 200
    assert rev.json()["validation_status"] == "validated"

    rep = phase3_client.post(
        f"/api/test-studio/questions/{q_id}/report",
        json={"user_id": user_id, "reason": "Typo in explanation", "details": "Needs replacement"},
    )
    assert rep.status_code == 200
    report_id = rep.json()["report_id"]

    res = phase3_client.post(
        f"/api/admin/test-studio/reports/{report_id}/resolve",
        headers=ADMIN_HEADERS,
        json={"confirm_defect": True, "notes": "Confirmed typo; free replacement granted."},
    )
    assert res.status_code == 200
    res_json = res.json()
    assert res_json["status"] == "confirmed_defect"
    assert res_json["replacement_issued"] is True
    assert res_json["allowance_restored"] is True

    with get_db_session() as session:
        updated_allowance = session.scalar(select(UsageAllowance).where(UsageAllowance.user_id == user_id))
        updated_q = session.get(Question, q_id)
        assert updated_allowance.regenerations_limit == 21
        assert updated_q.validation_status == "rejected"
        assert updated_q.is_active is False


def _make_pro_headers(session) -> dict[str, str]:
    exam = session.scalar(select(StudioExamination).where(StudioExamination.code == "jee_main"))
    user = User(email="pro3@examrankpredictor.in", auth_provider="email", role="student", is_active=True)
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
    return {"Authorization": f"Bearer {create_student_jwt(user)}"}


def test_smart_test_assembly_constraints_groups_shuffling_and_no_answer_leak(phase3_client: TestClient) -> None:
    with get_db_session() as session:
        pro_headers = _make_pro_headers(session)

    unverified_res = phase3_client.post(
        "/api/test-studio/tests/assemble",
        headers=pro_headers,
        json={
            "examination_code": "jee_main",
            "exam_year": 2027,
            "title": "Blocked Unverified Official Mock",
            "test_type": "full_mock",
            "mode": "official_pattern",
            "question_count": 10,
            "duration_minutes": 60,
        },
    )
    assert unverified_res.status_code == 422
    assert "locked" in unverified_res.json()["detail"].lower()

    bad_diff_res = phase3_client.post(
        "/api/test-studio/tests/assemble",
        headers=pro_headers,
        json={
            "examination_code": "jee_main",
            "title": "Invalid Difficulty Paper",
            "difficulty": "custom",
            "difficulty_distribution": {"easy_pct": 40, "medium_pct": 40, "hard_pct": 10},
            "question_count": 5,
        },
    )
    assert bad_diff_res.status_code == 422

    with get_db_session() as session:
        exam = session.scalar(select(StudioExamination).where(StudioExamination.code == "jee_main"))
        pat = session.scalar(
            select(ExaminationPattern).where(
                ExaminationPattern.examination_id == exam.id,
                ExaminationPattern.exam_year == 2027,
            )
        )
        pattern_id = pat.id

        # Seed 2 grouped passage questions + 5 standalone questions across easy/medium/hard
        q_g1 = _seed_question(
            session,
            question_text="Passage Question Alpha: Compute initial steady-state capacitor voltage across branches.",
            detailed_solution="Steady state blocks DC current.",
            options=[
                QuestionOptionInput(option_key="A", option_text="100 V", is_correct=True),
                QuestionOptionInput(option_key="B", option_text="50 V", is_correct=False),
                QuestionOptionInput(option_key="C", option_text="25 V", is_correct=False),
                QuestionOptionInput(option_key="D", option_text="None of the above", is_correct=False),
            ],
            correct_answer={"keys": ["A"]},
            difficulty="medium",
            validation_status="validated",
            group=QuestionGroupInput(
                group_type="passage",
                title="RC Transient Analysis",
                stimulus_text="A 10 microfarad capacitor is connected across a 100 V source through 2 kilo-ohm resistance.",
            ),
        )
        _seed_question(
            session,
            question_text="Passage Question Beta: Determine the RC exponential decay time constant in milliseconds.",
            detailed_solution="Time constant tau = R * C = 20 ms.",
            options=[
                QuestionOptionInput(option_key="A", option_text="20 ms", is_correct=True),
                QuestionOptionInput(option_key="B", option_text="10 ms", is_correct=False),
                QuestionOptionInput(option_key="C", option_text="5 ms", is_correct=False),
                QuestionOptionInput(option_key="D", option_text="None of the above", is_correct=False),
            ],
            correct_answer={"keys": ["A"]},
            difficulty="medium",
            validation_status="validated",
            group_id=q_g1["group"]["id"],
        )

        topics = [
            ("easy", "linear kinematics projectile range equation horizontal ground"),
            ("easy", "bernoulli theorem incompressible fluid dynamic pressure streamline"),
            ("medium", "moment of inertia solid cylinder rolling without slipping incline"),
            ("hard", "electrostatic gauss law concentric spherical shells electric field"),
            ("hard", "young double slit optical interference fringe width monochromatic wave"),
        ]
        for idx, (diff, phrase) in enumerate(topics, start=1):
            _seed_question(
                session,
                question_text=f"Standalone JEE Physics Problem {idx}: Analyse {phrase} carefully.",
                detailed_solution="Apply fundamental conservation laws and symmetry.",
                options=[
                    QuestionOptionInput(option_key="A", option_text=f"First result {idx}", is_correct=True),
                    QuestionOptionInput(option_key="B", option_text=f"Second result {idx}", is_correct=False),
                    QuestionOptionInput(option_key="C", option_text=f"Third result {idx}", is_correct=False),
                    QuestionOptionInput(option_key="D", option_text="All of the above", is_correct=False),
                ],
                correct_answer={"keys": ["A"]},
                difficulty=diff,
                validation_status="validated",
            )

    v_res = phase3_client.post(
        f"/api/admin/test-studio/patterns/{pattern_id}/verify",
        headers=ADMIN_HEADERS,
        json={"verification_status": "verified", "official_source_urls": ["https://jeemain.nta.nic.in/"]},
    )
    assert v_res.status_code == 200

    # 4a. Official-pattern mode never silently shrinks a 75-Q pattern -> reports exact shortage
    official_short = phase3_client.post(
        "/api/test-studio/tests/assemble",
        headers=pro_headers,
        json={
            "examination_code": "jee_main",
            "exam_year": 2027,
            "title": "Official Shortfall Check",
            "test_type": "full_mock",
            "mode": "official_pattern",
            "allow_partial": False,
        },
    )
    assert official_short.status_code == 422
    assert official_short.json()["detail"]["shortage"]["total_requested"] == 75

    # 4b. Custom practice shortfall check
    short_res = phase3_client.post(
        "/api/test-studio/tests/assemble",
        headers=pro_headers,
        json={
            "examination_code": "jee_main",
            "exam_year": 2027,
            "title": "Shortfall Check Test",
            "mode": "custom_practice",
            "subject_codes": ["physics"],
            "question_count": 15,
            "allow_partial": False,
        },
    )
    assert short_res.status_code == 422
    detail = short_res.json()["detail"]
    assert detail["shortage"]["total_requested"] == 15
    assert detail["shortage"]["total_available"] == 7

    # 5. Assemble 5 questions cleanly in custom_practice mode with shuffle_seed
    ok_res = phase3_client.post(
        "/api/test-studio/tests/assemble",
        headers=pro_headers,
        json={
            "examination_code": "jee_main",
            "exam_year": 2027,
            "title": "Verified Physics Practice Set",
            "test_type": "subject_wise",
            "mode": "custom_practice",
            "subject_codes": ["physics"],
            "question_count": 5,
            "difficulty": "custom",
            "difficulty_distribution": {"easy_pct": 20, "medium_pct": 40, "hard_pct": 40},
            "shuffle_seed": 42,
        },
    )
    assert ok_res.status_code == 200
    paper = ok_res.json()
    assert paper["total_questions"] == 5
    assert paper["status"] == "ready"
    assert len(paper["questions"]) == 5

    group_positions = [
        i for i, q in enumerate(paper["questions"]) if (q.get("group") or {}).get("id") is not None
    ]
    if len(group_positions) == 2:
        assert group_positions[1] - group_positions[0] == 1

    for q in paper["questions"]:
        assert "correct_answer" not in q
        assert "detailed_solution" not in q
        for opt in q["options"]:
            assert "is_correct" not in opt
        pos_sensitive = [o for o in q["options"] if "above" in o["option_text"].lower()]
        if pos_sensitive:
            assert q["options"][-1]["option_key"] == "D"
            assert "above" in q["options"][-1]["option_text"].lower()

    target_tq_id = paper["questions"][0]["test_question_id"]
    rep_res = phase3_client.post(
        f"/api/test-studio/tests/{paper['public_uid']}/questions/{target_tq_id}/replace",
        headers=pro_headers,
    )
    assert rep_res.status_code == 200
    updated_paper = rep_res.json()
    assert "correct_answer" not in updated_paper["questions"][0]
    assert updated_paper["questions"][0]["id"] != paper["questions"][0]["id"]
