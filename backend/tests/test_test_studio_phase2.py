"""Phase 2 tests: Syllabus hierarchy, question bank duplicate detection, versioning, templates, and AI batch generation."""

from __future__ import annotations

import json
import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.config import CONFIGS_DIR
from backend.app.main import create_app
from backend.app.registry import ExamRegistry
from backend.app.test_studio.ai_generator import (
    AIBudgetExceededError,
    BaseLLMProvider,
    LLMCallResult,
    generate_question_batch,
)
from backend.app.test_studio.database import get_db_session, reset_engine_cache
from backend.app.test_studio.exam_engine import sync_examinations_from_registry
from backend.app.test_studio.question_bank import instantiate_template_question
from backend.app.test_studio.syllabus import ensure_all_syllabuses_seeded


@pytest.fixture()
def phase2_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "phase2_test_studio.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    monkeypatch.setenv("TEST_STUDIO_DATABASE_URL", db_url)
    monkeypatch.setenv("RANK_PREDICTOR_ADMIN_KEY", "test-admin-passkey")
    monkeypatch.setenv("GEMINI_API_KEY", "secret-dummy-key-never-expose")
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


class StubLLMProvider(BaseLLMProvider):
    name = "gemini"

    def __init__(self, payload: dict) -> None:
        self.payload = payload
        self.calls = 0

    def generate_json(self, *, system_prompt: str, user_prompt: str, model: str, max_tokens: int = 3500, timeout_seconds: float = 35.0) -> LLMCallResult:
        self.calls += 1
        return LLMCallResult(
            provider="gemini",
            model=model,
            raw_text=json.dumps(self.payload),
            prompt_tokens=1200,
            completion_tokens=900,
            estimated_cost_inr=0.06,
        )


def test_syllabus_retrieval_and_admin_chapter_upsert(phase2_client: TestClient) -> None:
    res = phase2_client.get("/api/test-studio/exams/jee_main/syllabus")
    assert res.status_code == 200
    body = res.json()
    assert body["examination_code"] == "jee_main"
    assert len(body["subjects"]) == 3
    assert len(body["subjects"][0]["chapters"]) >= 4

    # Must block unauthenticated syllabus mutation
    assert phase2_client.post(
        "/api/admin/test-studio/syllabus/chapters",
        json={"examination_code": "jee_main", "subject_code": "physics", "chapter_name": "Fluid Mechanics", "is_official": True},
    ).status_code == 401

    assert phase2_client.post("/api/admin/auth/login", json={"admin_key": "test-admin-passkey"}).status_code == 200
    ch = phase2_client.post(
        "/api/admin/test-studio/syllabus/chapters",
        json={
            "examination_code": "jee_main",
            "subject_code": "physics",
            "chapter_name": "Fluid Mechanics",
            "syllabus_weight": 0.08,
            "class_level": "Class 11",
            "is_official": True,
        },
    )
    assert ch.status_code == 200 and ch.json()["is_official"] is True
    ch_id = ch.json()["id"]

    tp = phase2_client.post(
        "/api/admin/test-studio/syllabus/topics",
        json={"chapter_id": ch_id, "topic_name": "Bernoulli's Theorem & Venturimeter"},
    )
    assert tp.status_code == 200


def test_question_bank_creation_dedup_groups_templates_and_versioning(phase2_client: TestClient) -> None:
    assert phase2_client.post("/api/admin/auth/login", json={"admin_key": "test-admin-passkey"}).status_code == 200

    # Create a passage-grouped CLAT / JEE question with "All of the above" position-sensitive detection
    q_payload = {
        "examination_code": "jee_main",
        "subject_code": "physics",
        "question_type": "single_mcq",
        "question_text": "A uniform solid sphere rolls without slipping down an inclined plane of angle $30^\\circ$. Find its linear acceleration along the incline.",
        "options": [
            {"option_key": "A", "option_text": "$\\frac{5}{14}g$", "is_correct": True},
            {"option_key": "B", "option_text": "$\\frac{1}{2}g$", "is_correct": False},
            {"option_key": "C", "option_text": "$\\frac{2}{7}g$", "is_correct": False},
            {"option_key": "D", "option_text": "All of the above", "is_correct": False},
        ],
        "correct_answer": {"keys": ["A"]},
        "detailed_solution": "Using $a = \\frac{g \\sin\\theta}{1 + I/(mR^2)}$ with $I = \\frac{2}{5}mR^2$ and $\\sin 30^\\circ = 1/2$, we obtain $a = \\frac{5}{14}g$.",
        "ai_estimated_difficulty": "medium",
        "provenance": "human",
        "licensing_status": "original_authored",
    }
    created = phase2_client.post("/api/admin/test-studio/questions", json=q_payload)
    assert created.status_code == 200
    q_data = created.json()
    assert q_data["validation_status"] == "pending"
    assert q_data["empirical_difficulty"] is None
    assert q_data["options"][3]["is_position_sensitive"] is True

    # Exact / near-duplicate submission must be rejected 422
    dup_payload = {**q_payload, "question_text": "A uniform solid sphere rolls without slipping down an inclined plane of angle 30 deg. Find linear acceleration along incline!"}
    dup_resp = phase2_client.post("/api/admin/test-studio/questions", json=dup_payload)
    assert dup_resp.status_code == 422 and "Duplicate question rejected" in dup_resp.json()["detail"]

    # Update increments version_number and resets validation_status
    upd = phase2_client.patch(
        f"/api/admin/test-studio/questions/{q_data['id']}",
        json={"max_marks": 4.0, "ai_estimated_difficulty": "hard"},
    )
    assert upd.status_code == 200
    assert upd.json()["version_number"] == 2

    # Paginated search works
    listed = phase2_client.get("/api/admin/test-studio/questions?examination_code=jee_main&difficulty=hard")
    assert listed.status_code == 200 and listed.json()["total"] == 1

    # Parameterized template safe math instantiation
    txt, val, params = instantiate_template_question(
        "A block of mass {m} kg accelerates at {a} m/s^2. Calculate net force in Newtons.",
        {"m": (2, 10), "a": (3, 9)},
        "m * a",
        seed=42,
    )
    assert val == float(params["m"] * params["a"]) and "Calculate net force" in txt


def test_ai_batch_generator_validates_rejects_malformed_and_enforces_budgets(phase2_client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    assert phase2_client.post("/api/admin/auth/login", json={"admin_key": "test-admin-passkey"}).status_code == 200

    # Sanitized provider status MUST NOT leak API key values
    status_res = phase2_client.get("/api/admin/test-studio/ai-status")
    assert status_res.status_code == 200
    status_body = status_res.json()
    assert status_body["configured_providers"]["gemini"] is True
    assert "secret-dummy-key-never-expose" not in json.dumps(status_body)

    # Batch returning 1 valid item, 1 malformed item (missing solution/options), and 1 exact duplicate of item 1
    stub = StubLLMProvider(
        {
            "questions": [
                {
                    "question_type": "single_mcq",
                    "topic_name": "Dimensional Analysis",
                    "question_text": "What are the SI dimensional formula exponents for Planck's constant $h$?",
                    "options": [
                        {"key": "A", "text": "$[ML^2T^{-1}]$", "is_correct": True},
                        {"key": "B", "text": "$[ML^2T^{-2}]$", "is_correct": False},
                        {"key": "C", "text": "$[MLT^{-1}]$", "is_correct": False},
                        {"key": "D", "text": "$[M^2L^2T^{-1}]$", "is_correct": False},
                    ],
                    "correct_answer": {"keys": ["A"]},
                    "detailed_solution": "Since $E = h\\nu$, $[h] = [E]/[\\nu] = [ML^2T^{-2}]/[T^{-1}] = [ML^2T^{-1}]$.",
                    "difficulty": "easy",
                    "expected_time_seconds": 60,
                },
                {
                    "question_type": "single_mcq",
                    "question_text": "Short?",  # Fails min_length=10 -> malformed
                    "options": [],
                    "correct_answer": {},
                    "detailed_solution": "no",
                },
                {
                    "question_type": "single_mcq",
                    "topic_name": "Dimensional Analysis",
                    "question_text": "What are the SI dimensional formula exponents for Planck's constant $h$?",
                    "options": [
                        {"key": "A", "text": "$[ML^2T^{-1}]$", "is_correct": True},
                        {"key": "B", "text": "$[ML^2T^{-2}]$", "is_correct": False},
                    ],
                    "correct_answer": {"keys": ["A"]},
                    "detailed_solution": "Repeated question should be dropped by duplicate guard.",
                    "difficulty": "easy",
                    "expected_time_seconds": 60,
                },
            ]
        }
    )

    with get_db_session() as session:
        res1 = generate_question_batch(
            session,
            examination_code="jee_main",
            subject_code="physics",
            batch_size=3,
            provider_override=stub,
            idempotency_key="batch-key-001",
        )
        assert res1["inserted_count"] == 1
        assert res1["malformed_count"] == 1
        assert res1["duplicate_count"] == 1
        assert stub.calls == 1

        # Replaying same idempotency key does NOT re-call LLM or incur cost
        res_replay = generate_question_batch(
            session,
            examination_code="jee_main",
            subject_code="physics",
            batch_size=3,
            provider_override=stub,
            idempotency_key="batch-key-001",
        )
        assert res_replay["idempotent_replay"] is True
        assert stub.calls == 1

        # Enforce daily AI budget limit cleanly
        monkeypatch.setenv("TEST_STUDIO_DAILY_AI_BUDGET_INR", "0.01")
        with pytest.raises(AIBudgetExceededError):
            generate_question_batch(
                session,
                examination_code="jee_main",
                subject_code="physics",
                batch_size=2,
                provider_override=stub,
            )
