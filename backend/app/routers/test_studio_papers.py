"""Test Studio Paper Management, Editor Mutations, Regeneration & Signed PDF Export APIs."""

from __future__ import annotations

from datetime import datetime
import hashlib
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import joinedload

from backend.app.test_studio.assembler import replace_question_in_paper, serialize_test_paper
from backend.app.test_studio.auth_student import check_rate_limit, get_optional_student
from backend.app.test_studio.database import get_db_session
from backend.app.test_studio.mock_engine import score_question_response
from backend.app.test_studio.subscriptions import (
    EntitlementError,
    UsageAllowanceExceededError,
    enforce_student_entitlement,
    get_ist_date_and_next_reset,
    record_analytics_event,
    release_usage_allowance,
    reserve_usage_allowance,
)
from backend.app.test_studio.models import (
    AuditLog,
    Question,
    StudioExamination,
    TestPaper,
    TestQuestion,
)
from backend.app.test_studio.question_bank import (
    QuestionCreateInput,
    QuestionOptionInput,
    create_question_record,
    serialize_question,
)

PDFDocType = Literal["question_paper", "answer_key", "detailed_solutions", "combined"]
PDFLayout = Literal["single", "two_column"]

router = APIRouter(prefix="/api/test-studio", tags=["test-studio-papers"])


def _require_paper_access(paper: TestPaper, student: dict[str, Any] | None) -> None:
    """Enforce ownership checks on private student papers while keeping public demos accessible."""
    if paper.is_demo:
        return
    if student is None:
        raise HTTPException(status_code=401, detail="Authentication required to access private test papers.")
    if paper.user_id is not None and paper.user_id != student["id"]:
        raise HTTPException(status_code=403, detail="You do not have permission to access this test paper.")


class RenameTestPayload(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)


class PDFJobRequestPayload(BaseModel):
    doc_type: PDFDocType = "question_paper"
    paper_set: Literal["A", "B", "C", "D"] = "A"
    layout: PDFLayout = "single"


@router.get("/tests")
def list_recent_test_papers(
    exam_code: str | None = Query(None),
    limit: int = Query(20, ge=1, le=50),
    student: dict[str, Any] | None = Depends(get_optional_student),
) -> list[dict[str, Any]]:
    with get_db_session() as session:
        q = select(TestPaper).order_by(TestPaper.created_at.desc(), TestPaper.id.desc()).limit(limit)
        if student is not None:
            q = q.where((TestPaper.user_id == student["id"]) | (TestPaper.is_demo.is_(True)))
        else:
            q = q.where(TestPaper.is_demo.is_(True))
        if exam_code:
            exam = session.scalar(select(StudioExamination).where(StudioExamination.code == exam_code))
            if exam:
                q = q.where(TestPaper.examination_id == exam.id)
            else:
                return []
        rows = session.scalars(q).all()
        exam_map = {e.id: e for e in session.scalars(select(StudioExamination)).all()}
        return [
            {
                "id": p.id,
                "public_uid": p.public_uid,
                "title": p.title,
                "examination_code": exam_map[p.examination_id].code if p.examination_id in exam_map else "",
                "examination_name": exam_map[p.examination_id].short_name if p.examination_id in exam_map else "",
                "mode": p.mode,
                "test_type": p.test_type,
                "is_demo": p.is_demo,
                "total_questions": p.total_questions,
                "maximum_marks": p.maximum_marks,
                "duration_minutes": p.duration_minutes,
                "language": p.language,
                "status": p.status,
                "created_at": p.created_at.isoformat() if p.created_at else None,
            }
            for p in rows
        ]


@router.patch("/tests/{public_uid}")
def rename_test_paper(
    public_uid: str,
    payload: RenameTestPayload,
    student: dict[str, Any] | None = Depends(get_optional_student),
) -> dict[str, Any]:
    with get_db_session() as session:
        paper = session.scalar(select(TestPaper).where(TestPaper.public_uid == public_uid))
        if paper is None:
            raise HTTPException(status_code=404, detail=f"Test paper '{public_uid}' not found.")
        _require_paper_access(paper, student)
        paper.title = payload.title.strip()
        session.add(
            AuditLog(
                actor_role="student",
                action="rename_test_paper",
                resource_type="test_paper",
                resource_id=paper.public_uid,
                metadata_json="{}",
            )
        )
        session.commit()
        return serialize_test_paper(session, public_uid, include_answers=False)


@router.post("/tests/{paper_uid}/questions/{test_question_id:int}/regenerate")
def regenerate_test_question(
    paper_uid: str,
    test_question_id: int,
    student: dict[str, Any] | None = Depends(get_optional_student),
) -> dict[str, Any]:
    """Swap/regenerate a single question slot using regeneration fair-usage allowance (does NOT consume daily 10-test limit)."""
    user_id = student["id"] if student else None
    with get_db_session() as session:
        paper = session.scalar(select(TestPaper).where(TestPaper.public_uid == paper_uid))
        if paper is None:
            raise HTTPException(status_code=404, detail=f"Test paper '{paper_uid}' not found.")
        _require_paper_access(paper, student)
        exam = session.get(StudioExamination, paper.examination_id)
        reserved_regen = False
        if not paper.is_demo:
            try:
                enforce_student_entitlement(
                    session,
                    user_id=user_id,
                    examination_code=exam.code if exam else None,
                    is_demo=False,
                )
                if user_id is not None:
                    reserve_usage_allowance(session, user_id, "regenerations", 1)
                    reserved_regen = True
            except EntitlementError as exc:
                raise HTTPException(
                    status_code=exc.status_code,
                    detail={"error_code": exc.error_code, "message": str(exc), **exc.extra},
                ) from exc
            except UsageAllowanceExceededError as exc:
                raise HTTPException(
                    status_code=429,
                    detail={"error_code": exc.error_code, "message": str(exc), **exc.extra},
                ) from exc
        try:
            return replace_question_in_paper(
                session,
                paper_uid=paper_uid,
                test_question_id=test_question_id,
                actor="student_regenerate",
            )
        except ValueError as exc:
            if reserved_regen and user_id is not None:
                release_usage_allowance(session, user_id, "regenerations", 1)
            status_code = 404 if "not found" in str(exc).lower() else 422
            raise HTTPException(status_code=status_code, detail=str(exc)) from exc


@router.get("/tests/{public_uid}/sets/{paper_set}")
def get_test_paper_by_set(
    public_uid: str,
    paper_set: str,
    student: dict[str, Any] | None = Depends(get_optional_student),
) -> dict[str, Any]:
    clean_set = paper_set.strip().upper()
    if clean_set not in {"A", "B", "C", "D"}:
        raise HTTPException(status_code=422, detail="paper_set must be A, B, C, or D.")
    from backend.app.test_studio.pdf_generator import paper_set_seed

    seed = paper_set_seed(public_uid, clean_set)
    with get_db_session() as session:
        paper = session.scalar(select(TestPaper).where(TestPaper.public_uid == public_uid))
        if paper is None:
            raise HTTPException(status_code=404, detail=f"Test paper '{public_uid}' not found.")
        _require_paper_access(paper, student)
        try:
            data = serialize_test_paper(
                session,
                public_uid,
                include_answers=False,
                shuffle_options_seed=seed,
            )
            data["paper_set"] = clean_set
            return data
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/tests/{paper_uid}/pdf-jobs")
def create_pdf_export_job(
    paper_uid: str,
    payload: PDFJobRequestPayload,
    student: dict[str, Any] | None = Depends(get_optional_student),
) -> dict[str, Any]:
    with get_db_session() as session:
        paper = session.scalar(select(TestPaper).where(TestPaper.public_uid == paper_uid))
        if paper is None:
            raise HTTPException(status_code=404, detail=f"Test paper '{paper_uid}' not found.")
        _require_paper_access(paper, student)
        owner_uid = None if paper.is_demo else paper.user_id

    from backend.app.test_studio.pdf_generator import create_signed_pdf_token, submit_pdf_export_job

    job = submit_pdf_export_job(
        paper_uid,
        doc_type=payload.doc_type,
        paper_set=payload.paper_set,
        layout=payload.layout,
    )
    sig, exp = create_signed_pdf_token(
        paper_uid,
        doc_type=payload.doc_type,
        paper_set=payload.paper_set,
        layout=payload.layout,
        owner_user_id=owner_uid,
    )
    signed_url = (
        f"/api/test-studio/tests/{paper_uid}/pdf"
        f"?doc_type={payload.doc_type}&paper_set={payload.paper_set}&layout={payload.layout}&exp={exp}&sig={sig}"
    )
    return {
        "job_id": job.job_id,
        "status": job.status,
        "error": job.error,
        "signed_url": signed_url,
        "expires_at": exp,
        "doc_type": payload.doc_type,
        "paper_set": payload.paper_set,
        "layout": payload.layout,
    }


@router.get("/tests/{paper_uid}/pdf-jobs/{job_id}")
def poll_pdf_export_job(
    paper_uid: str,
    job_id: str,
    student: dict[str, Any] | None = Depends(get_optional_student),
) -> dict[str, Any]:
    with get_db_session() as session:
        paper = session.scalar(select(TestPaper).where(TestPaper.public_uid == paper_uid))
        if paper is None:
            raise HTTPException(status_code=404, detail=f"Test paper '{paper_uid}' not found.")
        _require_paper_access(paper, student)
        owner_uid = None if paper.is_demo else paper.user_id

    from backend.app.test_studio.pdf_generator import create_signed_pdf_token, get_pdf_export_job

    job = get_pdf_export_job(job_id)
    if job is None or job.paper_uid != paper_uid:
        raise HTTPException(status_code=404, detail="PDF export job not found.")
    sig, exp = create_signed_pdf_token(
        paper_uid,
        doc_type=job.doc_type,
        paper_set=job.paper_set,
        layout=job.layout,
        owner_user_id=owner_uid,
    )
    return {
        "job_id": job.job_id,
        "status": job.status,
        "error": job.error,
        "signed_url": (
            f"/api/test-studio/tests/{paper_uid}/pdf"
            f"?doc_type={job.doc_type}&paper_set={job.paper_set}&layout={job.layout}&exp={exp}&sig={sig}"
        ),
        "expires_at": exp,
    }


@router.get("/tests/{paper_uid}/pdf")
def download_signed_pdf(
    paper_uid: str,
    doc_type: PDFDocType = Query("question_paper"),
    paper_set: str = Query("A"),
    layout: PDFLayout = Query("single"),
    exp: int = Query(...),
    sig: str = Query(...),
    student: dict[str, Any] | None = Depends(get_optional_student),
) -> Response:
    with get_db_session() as session:
        paper = session.scalar(select(TestPaper).where(TestPaper.public_uid == paper_uid))
        if paper is None:
            raise HTTPException(status_code=404, detail=f"Test paper '{paper_uid}' not found.")
        owner_uid = None if paper.is_demo else paper.user_id
        if not paper.is_demo and student is not None and paper.user_id is not None and paper.user_id != student["id"]:
            raise HTTPException(status_code=403, detail="You do not have permission to download this test PDF.")

        from backend.app.test_studio.pdf_generator import generate_test_paper_pdf, verify_signed_pdf_token

        if not verify_signed_pdf_token(
            paper_uid,
            doc_type=doc_type,
            paper_set=paper_set,
            layout=layout,
            exp=exp,
            sig=sig,
            owner_user_id=owner_uid,
        ):
            raise HTTPException(status_code=403, detail="Invalid or expired signed PDF download token.")

        try:
            pdf_bytes, filename = generate_test_paper_pdf(
                session,
                paper_uid,
                doc_type=doc_type,
                paper_set=paper_set,
                layout=layout,
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "private, no-store",
            "X-Robots-Tag": "noindex, nofollow",
        },
    )


@router.post("/demo/bootstrap")
def bootstrap_public_demo_paper(
    request: Request,
    exam_code: str = Query("jee_main"),
) -> dict[str, Any]:
    """Return or build a verified, free visitor demonstration paper without requiring signup."""
    client_ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "local")).split(",")[0].strip()
    check_rate_limit(f"demo:{client_ip}", max_requests=60, window_seconds=300)
    clean_code = exam_code.strip().lower() or "jee_main"
    with get_db_session() as session:
        exam = session.scalar(select(StudioExamination).where(StudioExamination.code == clean_code))
        if exam is None:
            raise HTTPException(status_code=404, detail=f"Examination '{clean_code}' not found.")

        existing_demo = session.scalar(
            select(TestPaper)
            .where(TestPaper.is_demo.is_(True), TestPaper.examination_id == exam.id)
            .order_by(TestPaper.id.desc())
        )
        if existing_demo is not None:
            record_analytics_event(session, "demo_started", examination_code=exam.code)
            session.commit()
            return serialize_test_paper(session, existing_demo.public_uid, include_answers=False)

        import json
        from backend.app.test_studio.bank_seed import ensure_starter_bank_for_exam
        from backend.app.test_studio.models import Subject, TestBlueprint

        ensure_starter_bank_for_exam(session, exam.code, actor="demo_seed")
        picked_questions = list(
            session.scalars(
                select(Question)
                .where(
                    Question.examination_id == exam.id,
                    Question.is_active.is_(True),
                    Question.validation_status == "validated",
                )
                .order_by(Question.id.asc())
                .limit(5)
            ).all()
        )
        if not picked_questions:
            raise HTTPException(status_code=503, detail=f"Starter bank unavailable for '{exam.code}'.")

        subj_map = {
            s.id: s.name
            for s in session.scalars(select(Subject).where(Subject.examination_id == exam.id)).all()
        }
        total_max = sum(float(q.max_marks) for q in picked_questions)
        title = f"ExamRank Test Studio — Free Visitor Demo Paper ({exam.short_name} Sample)"

        bp = TestBlueprint(
            examination_id=exam.id,
            title=title,
            test_type="custom_practice",
            mode="custom_practice",
            config_json=json.dumps({"is_demo": True, "exam_code": exam.code}),
        )
        session.add(bp)
        session.flush()
        paper = TestPaper(
            public_uid=f"demo_{exam.code}",
            blueprint_id=bp.id,
            examination_id=exam.id,
            title=title,
            mode="custom_practice",
            test_type="custom_practice",
            is_demo=True,
            is_official_pattern_eligible=False,
            total_questions=len(picked_questions),
            maximum_marks=total_max,
            duration_minutes=15,
            language="en",
            status="ready",
        )
        session.add(paper)
        session.flush()

        for idx, q_obj in enumerate(picked_questions, start=1):
            session.add(
                TestQuestion(
                    test_paper_id=paper.id,
                    question_id=q_obj.id,
                    question_number=idx,
                    section_name=subj_map.get(q_obj.subject_id, "General"),
                    display_order=idx,
                    max_marks=q_obj.max_marks,
                    negative_marks=q_obj.negative_marks,
                )
            )
        record_analytics_event(session, "demo_started", examination_code=exam.code)
        session.commit()
        return serialize_test_paper(session, paper.public_uid, include_answers=False)


class DailyChallengeSubmission(BaseModel):
    ist_date: str = Field(..., min_length=10, max_length=10)
    answers: dict[int, dict[str, Any]] = Field(default_factory=dict)
    question_ids: list[int] | None = None
    examination_code: str | None = None


@router.get("/daily-challenge")
def get_verified_daily_challenge(
    exam_code: str | None = Query(None),
) -> dict[str, Any]:
    """Serve today's verified bank-only Daily Practice Challenge (IST date rotation, zero live AI cost)."""
    ist_date, resets_at = get_ist_date_and_next_reset()
    with get_db_session() as session:
        from backend.app.test_studio.bank_seed import ensure_starter_bank_for_exam

        stmt = select(Question).where(
            Question.is_active.is_(True),
            Question.validation_status == "validated",
        )
        exam_label = "Cross-Exam Verified Practice"
        resolved_code = "mixed"
        if exam_code and exam_code.strip().lower() != "mixed":
            clean_code = exam_code.strip().lower()
            exam = session.scalar(select(StudioExamination).where(StudioExamination.code == clean_code))
            if exam is None:
                raise HTTPException(status_code=404, detail=f"Examination '{clean_code}' not found.")
            existing_exam_q = session.scalars(stmt.where(Question.examination_id == exam.id).limit(1)).first()
            if existing_exam_q is None:
                ensure_starter_bank_for_exam(session, exam.code, actor="daily_challenge_seed")
            stmt = stmt.where(Question.examination_id == exam.id)
            exam_label = exam.short_name
            resolved_code = exam.code

        pool = list(session.scalars(stmt.order_by(Question.id.asc()).limit(100)).all())
        if not pool:
            # Cold-start convenience: seed starter bank cleanly without triggering live AI calls
            ensure_starter_bank_for_exam(session, resolved_code if resolved_code != "mixed" else "jee_main", actor="daily_challenge_seed")
            pool = list(session.scalars(stmt.order_by(Question.id.asc()).limit(100)).all())

        if not pool:
            raise HTTPException(
                status_code=404,
                detail="No validated question bank items found yet; launch Demo first to seed initial questions.",
            )

        selected = sorted(
            pool,
            key=lambda q: hashlib.sha256(f"{ist_date}:{resolved_code}:{q.id}".encode("utf-8")).hexdigest(),
        )[:5]
        serialized = [serialize_question(session, q.id, include_answers=False) for q in selected]
        for idx, item in enumerate(serialized, start=1):
            item["challenge_number"] = idx

        return {
            "ist_date": ist_date,
            "resets_at_ist": resets_at,
            "examination_code": resolved_code,
            "examination_label": exam_label,
            "question_bank_only": True,
            "questions": serialized,
        }


@router.post("/daily-challenge/submit")
def submit_verified_daily_challenge(payload: DailyChallengeSubmission) -> dict[str, Any]:
    """Score today's Daily Practice Challenge or Free Demo set server-side without leaking answers upfront."""
    with get_db_session() as session:
        raw_ids = list(payload.question_ids or []) + list(payload.answers.keys())
        seen: set[int] = set()
        q_ids: list[int] = []
        for qid in raw_ids:
            iv = int(qid)
            if iv > 0 and iv not in seen:
                seen.add(iv)
                q_ids.append(iv)
        questions_map = (
            {
                q.id: q
                for q in session.scalars(
                    select(Question).where(
                        Question.id.in_(q_ids),
                        Question.is_active.is_(True),
                        Question.validation_status == "validated",
                    )
                ).all()
            }
            if q_ids
            else {}
        )
        questions = [questions_map[qid] for qid in q_ids if qid in questions_map]
        total_score = 0.0
        max_marks = 0.0
        correct = 0
        incorrect = 0
        unattempted = 0
        results = []
        for q in questions:
            tq_stub = TestQuestion(
                id=0,
                test_paper_id=0,
                question_id=q.id,
                question_number=1,
                display_order=1,
                max_marks=q.max_marks,
                negative_marks=q.negative_marks,
            )
            is_ok, awarded, neg, _ = score_question_response(q, tq_stub, payload.answers.get(q.id))
            max_marks += float(q.max_marks)
            total_score += awarded
            if is_ok is True:
                correct += 1
            elif is_ok is False:
                incorrect += 1
            else:
                unattempted += 1
            full_q = serialize_question(session, q.id, include_answers=True)
            results.append(
                {
                    "question_id": q.id,
                    "is_correct": is_ok,
                    "marks_awarded": awarded,
                    "negative_deducted": neg,
                    "correct_answer": full_q.get("correct_answer"),
                    "detailed_solution": full_q.get("detailed_solution"),
                }
            )
        record_analytics_event(
            session,
            "daily_challenge_submitted",
            examination_code=payload.examination_code.strip().lower() if payload.examination_code else None,
            metadata={"ist_date": payload.ist_date, "answered_count": len(results)},
        )
        session.commit()
        return {
            "ist_date": payload.ist_date,
            "total_score": round(total_score, 2),
            "maximum_marks": round(max_marks, 2),
            "correct_count": correct,
            "incorrect_count": incorrect,
            "unattempted_count": unattempted,
            "results": results,
        }
