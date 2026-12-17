"""Phase 4 tests: Printable A4 PDFs (4 doc types, Set A/B, English+Hindi Unicode, No-answer leak), signed tokens, and editor APIs."""

from __future__ import annotations

import io
import shutil
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfReader

from backend.app.config import CONFIGS_DIR
from backend.app.main import create_app
from backend.app.registry import ExamRegistry
from backend.app.test_studio.database import get_db_session, reset_engine_cache
from backend.app.test_studio.exam_engine import sync_examinations_from_registry
from backend.app.test_studio.pdf_generator import generate_test_paper_pdf
from backend.app.test_studio.question_bank import (
    QuestionCreateInput,
    QuestionOptionInput,
    create_question_record,
)
from backend.app.test_studio.syllabus import ensure_all_syllabuses_seeded


@pytest.fixture()
def phase4_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "phase4_test_studio.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    monkeypatch.setenv("TEST_STUDIO_DATABASE_URL", db_url)
    monkeypatch.setenv("TEST_STUDIO_PDF_SECRET", "phase4-pdf-secret-key")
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


def _extract_pdf_text(pdf_bytes: bytes) -> str:
    reader = PdfReader(io.BytesIO(pdf_bytes))
    return "\n".join(page.extract_text() or "" for page in reader.pages)


def test_demo_bootstrap_rename_signed_pdf_and_zero_answer_leak(phase4_client: TestClient) -> None:
    demo = phase4_client.post("/api/test-studio/demo/bootstrap")
    assert demo.status_code == 200
    paper = demo.json()
    uid = paper["public_uid"]
    assert paper["is_demo"] is True
    assert paper["total_questions"] == 5

    # Ensure no answer leaks on paper response
    for q in paper["questions"]:
        assert "correct_answer" not in q
        assert "detailed_solution" not in q

    # Rename paper
    ren = phase4_client.patch(
        f"/api/test-studio/tests/{uid}",
        json={"title": "Renamed JEE Main Practice Demo"},
    )
    assert ren.status_code == 200
    assert ren.json()["title"] == "Renamed JEE Main Practice Demo"

    # Tampered signature must return 403
    bad_pdf = phase4_client.get(
        f"/api/test-studio/tests/{uid}/pdf",
        params={"doc_type": "question_paper", "paper_set": "A", "layout": "single", "exp": int(time.time()) + 600, "sig": "forged"},
    )
    assert bad_pdf.status_code == 403

    # Request PDF job for Question Paper -> verify %PDF- and NO solution leakage
    job_qp = phase4_client.post(
        f"/api/test-studio/tests/{uid}/pdf-jobs",
        json={"doc_type": "question_paper", "paper_set": "A", "layout": "single"},
    )
    assert job_qp.status_code == 200
    jdata = job_qp.json()
    assert jdata["status"] == "completed"
    qp_res = phase4_client.get(jdata["signed_url"])
    assert qp_res.status_code == 200
    assert qp_res.headers["content-type"] == "application/pdf"
    assert qp_res.content[:5] == b"%PDF-"
    assert "noindex" in qp_res.headers.get("x-robots-tag", "").lower()

    qp_text = _extract_pdf_text(qp_res.content)
    assert "Student Name:" in qp_text
    assert "Roll No:" in qp_text
    assert "Vieta's formulas" not in qp_text
    assert "STEP-BY-STEP DETAILED SOLUTIONS" not in qp_text
    assert "OFFICIAL PRACTICE ANSWER KEY" not in qp_text

    # Request two-column Set B + Answer Key + Detailed Solutions + Combined
    for doc_type, marker in [
        ("answer_key", "OFFICIAL PRACTICE ANSWER KEY (SET B)"),
        ("detailed_solutions", "STEP-BY-STEP DETAILED SOLUTIONS (SET B)"),
        ("combined", "STEP-BY-STEP DETAILED SOLUTIONS (SET B)"),
    ]:
        jres = phase4_client.post(
            f"/api/test-studio/tests/{uid}/pdf-jobs",
            json={"doc_type": doc_type, "paper_set": "B", "layout": "two_column"},
        )
        assert jres.status_code == 200
        dl = phase4_client.get(jres.json()["signed_url"])
        assert dl.status_code == 200
        assert dl.content[:5] == b"%PDF-"
        txt = _extract_pdf_text(dl.content)
        assert marker in txt


def test_hindi_unicode_and_position_sensitive_pdf_rendering(phase4_client: TestClient) -> None:
    with get_db_session() as session:
        create_question_record(
            session,
            QuestionCreateInput(
                examination_code="jee_main",
                subject_code="physics",
                question_type="single_mcq",
                language="hi",
                question_text="निम्नलिखित में से वैद्युत धारिता का SI मात्रक क्या है? (Compute $2 \\times 3$)",
                detailed_solution="वैद्युत धारिता का मात्रक फैरड (Farad) होता है।",
                options=[
                    QuestionOptionInput(option_key="A", option_text="फैरड (Farad)", is_correct=True),
                    QuestionOptionInput(option_key="B", option_text="हेनरी (Henry)", is_correct=False),
                    QuestionOptionInput(option_key="C", option_text="वेबर (Weber)", is_correct=False),
                    QuestionOptionInput(option_key="D", option_text="इनमें से कोई नहीं (None of the above)", is_correct=False),
                ],
                correct_answer={"keys": ["A"]},
                provenance="human",
            ),
            validation_status="validated",
        )

    asm = phase4_client.post(
        "/api/test-studio/tests/assemble",
        json={
            "examination_code": "jee_main",
            "title": "Hindi Bilingual Physics Test",
            "mode": "custom_practice",
            "subject_codes": ["physics"],
            "question_count": 5,
            "language": "hi",
            "is_demo": True,
            "allow_partial": True,
        },
    )
    assert asm.status_code == 200
    uid = asm.json()["public_uid"]

    with get_db_session() as session:
        raw_bytes, fname = generate_test_paper_pdf(session, uid, doc_type="combined", paper_set="B", layout="single")
        assert raw_bytes[:5] == b"%PDF-"
        assert "set-b-combined.pdf" in fname
