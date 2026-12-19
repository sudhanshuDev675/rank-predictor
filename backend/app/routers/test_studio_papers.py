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
from backend.app.test_studio.pdf_generator import (
    PDFLayout,
    PDFDocType,
    create_signed_pdf_token,
    generate_test_paper_pdf,
    get_pdf_export_job,
    paper_set_seed,
    submit_pdf_export_job,
    verify_signed_pdf_token,
)
from backend.app.test_studio.question_bank import (
    QuestionCreateInput,
    QuestionOptionInput,
    create_question_record,
    serialize_question,
)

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
def bootstrap_public_demo_paper(request: Request) -> dict[str, Any]:
    """Return or build a verified, free visitor demonstration paper without requiring signup."""
    client_ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "local")).split(",")[0].strip()
    check_rate_limit(f"demo:{client_ip}", max_requests=60, window_seconds=300)
    with get_db_session() as session:
        existing_demo = session.scalar(
            select(TestPaper).where(TestPaper.is_demo.is_(True)).order_by(TestPaper.id.desc())
        )
        if existing_demo is not None:
            record_analytics_event(session, "demo_started", examination_code="jee_main")
            session.commit()
            return serialize_test_paper(session, existing_demo.public_uid, include_answers=False)

        exam = session.scalar(select(StudioExamination).where(StudioExamination.code == "jee_main"))
        if exam is None:
            raise HTTPException(status_code=503, detail="Examinations not initialized yet.")

        # Seed 5 original, SymPy-consistent, curated Physics/Chemistry/Mathematics demonstration questions
        demo_items = [
            {
                "subject": "physics",
                "type": "single_mcq",
                "text": "A particle starts from rest with uniform acceleration $4\\,\\text{m/s}^2$. What distance does it cover in the first $5\\,\\text{s}$?",
                "sol": "Using $s = ut + \\frac{1}{2}at^2$ with $u = 0$, $a = 4$, $t = 5$: $s = 0.5 * 4 * 25 = 50$ m.",
                "opts": [("A", "25 m", False), ("B", "50 m", True), ("C", "75 m", False), ("D", "100 m", False)],
                "ans": {"keys": ["B"]},
                "diff": "easy",
            },
            {
                "subject": "physics",
                "type": "numerical",
                "text": "Two resistors of $6\\,\\Omega$ and $3\\,\\Omega$ are connected in parallel across a $12\\,\\text{V}$ ideal battery. Find the total current (in A) drawn from the battery.",
                "sol": "Equivalent resistance $R_{eq} = (6*3)/(6+3) = 2$ ohm. Total current $I = 12/2 = 6$. Final Answer: 6",
                "opts": [],
                "ans": {"value": "6", "tolerance": 0.01},
                "diff": "medium",
            },
            {
                "subject": "chemistry",
                "type": "single_mcq",
                "text": "What is the pH of a $10^{-3}\\,\\text{M}$ aqueous $\\text{HCl}$ solution at $298\\,\\text{K}$, assuming complete dissociation?",
                "sol": "Since $\\text{HCl}$ is a strong monoprotic acid, $[H^+] = 10^{-3}$ M, hence $\\text{pH} = -\\log_{10}(10^{-3}) = 3$.",
                "opts": [("A", "1", False), ("B", "2", False), ("C", "3", True), ("D", "4", False)],
                "ans": {"keys": ["C"]},
                "diff": "easy",
            },
            {
                "subject": "mathematics",
                "type": "single_mcq",
                "text": "If the roots of $x^2 - 7x + 12 = 0$ are $\\alpha$ and $\\beta$, what is the value of $\\alpha^2 + \\beta^2$?",
                "sol": "From Vieta's formulas, $\\alpha + \\beta = 7$ and $\\alpha\\beta = 12$. So $\\alpha^2 + \\beta^2 = 7^2 - 2*12 = 49 - 24 = 25$.",
                "opts": [("A", "25", True), ("B", "37", False), ("C", "49", False), ("D", "61", False)],
                "ans": {"keys": ["A"]},
                "diff": "medium",
            },
            {
                "subject": "mathematics",
                "type": "single_mcq",
                "text": "Evaluate the definite integral $\\int_0^2 3x^2\\,dx$.",
                "sol": "Antiderivative of $3x^2$ is $x^3$. Evaluating from $0$ to $2$ gives $2^3 - 0^3 = 8$.",
                "opts": [("A", "4", False), ("B", "6", False), ("C", "8", True), ("D", "12", False)],
                "ans": {"keys": ["C"]},
                "diff": "easy",
            },
        ]

        q_ids: list[int] = []
        for item in demo_items:
            existing = session.scalar(
                select(Question).where(
                    Question.examination_id == exam.id,
                    Question.question_text == item["text"],
                )
            )
            if existing is None:
                rec = create_question_record(
                    session,
                    QuestionCreateInput(
                        examination_code="jee_main",
                        subject_code=item["subject"],
                        question_type=item["type"],
                        question_text=item["text"],
                        detailed_solution=item["sol"],
                        options=[
                            QuestionOptionInput(option_key=k, option_text=txt, is_correct=ok)
                            for k, txt, ok in item["opts"]
                        ],
                        correct_answer=item["ans"],
                        ai_estimated_difficulty=item["diff"],
                        max_marks=4.0,
                        negative_marks=1.0 if item["type"] != "numerical" else 0.0,
                        provenance="human",
                    ),
                    validation_status="validated",
                    similarity_threshold=0.98,
                    actor="demo_seed",
                )
                q_ids.append(rec["id"])
            else:
                existing.validation_status = "validated"
                q_ids.append(existing.id)
        session.commit()

        from backend.app.test_studio.models import TestBlueprint

        bp = TestBlueprint(
            examination_id=exam.id,
            title="ExamRank Test Studio — Free Visitor Demo Paper (JEE Main Sample)",
            test_type="custom_practice",
            mode="custom_practice",
            config_json='{"is_demo": true}',
        )
        session.add(bp)
        session.flush()
        paper = TestPaper(
            public_uid=f"demo_{exam.code}",
            blueprint_id=bp.id,
            examination_id=exam.id,
            title="ExamRank Test Studio — Free Visitor Demo Paper (JEE Main Sample)",
            mode="custom_practice",
            test_type="custom_practice",
            is_demo=True,
            is_official_pattern_eligible=False,
            total_questions=len(q_ids),
            maximum_marks=float(len(q_ids) * 4),
            duration_minutes=15,
            language="en",
            status="ready",
        )
        session.add(paper)
        session.flush()

        for idx, qid in enumerate(q_ids, start=1):
            q_obj = session.get(Question, qid)
            assert q_obj is not None
            session.add(
                TestQuestion(
                    test_paper_id=paper.id,
                    question_id=qid,
                    question_number=idx,
                    section_name=demo_items[idx - 1]["subject"].title(),
                    display_order=idx,
                    max_marks=q_obj.max_marks,
                    negative_marks=q_obj.negative_marks,
                )
            )
        record_analytics_event(session, "demo_started", examination_code="jee_main")
        session.commit()
        return serialize_test_paper(session, paper.public_uid, include_answers=False)


class DailyChallengeSubmission(BaseModel):
    ist_date: str = Field(..., min_length=10, max_length=10)
    answers: dict[int, dict[str, Any]] = Field(default_factory=dict)


@router.get("/daily-challenge")
def get_verified_daily_challenge(
    exam_code: str | None = Query(None),
) -> dict[str, Any]:
    """Serve today's verified bank-only Daily Practice Challenge (IST date rotation, zero live AI cost)."""
    ist_date, resets_at = get_ist_date_and_next_reset()
    with get_db_session() as session:
        stmt = select(Question).where(
            Question.is_active.is_(True),
            Question.validation_status == "validated",
        )
        exam_label = "Cross-Exam Verified Practice"
        resolved_code = "mixed"
        if exam_code:
            exam = session.scalar(select(StudioExamination).where(StudioExamination.code == exam_code.strip().lower()))
            if exam:
                exam_stmt = stmt.where(Question.examination_id == exam.id)
                if session.scalars(exam_stmt.limit(1)).first() is not None:
                    stmt = exam_stmt
                    exam_label = exam.short_name
                    resolved_code = exam.code

        pool = list(session.scalars(stmt.order_by(Question.id.asc()).limit(100)).all())
        if not pool:
            # Cold-start convenience: bootstrap curated demo questions cleanly without triggering live AI calls
            session.close()
            try:
                from starlette.requests import Request as StarletteRequest

                fake_req = StarletteRequest({"type": "http", "headers": [], "client": ("127.0.0.1", 0)})
                bootstrap_public_demo_paper(fake_req)
            except Exception:
                pass
            with get_db_session() as refreshed:
                pool = list(
                    refreshed.scalars(
                        select(Question)
                        .where(Question.is_active.is_(True), Question.validation_status == "validated")
                        .order_by(Question.id.asc())
                        .limit(100)
                    ).all()
                )
                if not pool:
                    raise HTTPException(
                        status_code=404,
                        detail="No validated question bank items found yet; launch Demo first to seed initial questions.",
                    )
                selected = sorted(
                    pool,
                    key=lambda q: hashlib.sha256(f"{ist_date}:{resolved_code}:{q.id}".encode("utf-8")).hexdigest(),
                )[:5]
                serialized = [serialize_question(refreshed, q.id, include_answers=False) for q in selected]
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
    """Score today's Daily Practice Challenge server-side and return detailed solutions without leaking upfront."""
    with get_db_session() as session:
        q_ids = [int(qid) for qid in payload.answers.keys() if int(qid) > 0]
        questions = (
            list(
                session.scalars(
                    select(Question).where(
                        Question.id.in_(q_ids),
                        Question.is_active.is_(True),
                        Question.validation_status == "validated",
                    )
                ).all()
            )
            if q_ids
            else []
        )
        total_score = 0.0
        max_marks = 0.0
        correct = 0
        incorrect = 0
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
            metadata={"ist_date": payload.ist_date, "answered_count": len(results)},
        )
        session.commit()
        return {
            "ist_date": payload.ist_date,
            "total_score": round(total_score, 2),
            "maximum_marks": round(max_marks, 2),
            "correct_count": correct,
            "incorrect_count": incorrect,
            "results": results,
        }
