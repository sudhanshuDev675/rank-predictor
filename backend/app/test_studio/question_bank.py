"""Central reusable question bank, duplicate detection, versioning, and parameterized templates."""

from __future__ import annotations

import hashlib
import json
import math
import random
import re
import uuid
from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from backend.app.test_studio.models import (
    AuditLog,
    Chapter,
    Question,
    QuestionGroup,
    QuestionOption,
    StudioExamination,
    Subject,
    Topic,
)
from backend.app.test_studio.schemas import QUESTION_TYPE_ENUM

POSITION_SENSITIVE_PATTERNS = (
    "all of the above",
    "none of the above",
    "none of these",
    "all of these",
    "both a and b",
    "both (a) and (b)",
    "both 1 and 2",
    "either a or b",
    "more than one of the above",
)


def normalize_question_text(text: str) -> str:
    """Produce canonical lowercased alphanumeric representation for exact-duplicate hashing."""
    stripped = re.sub(r"\$\$?|\\[\(\)\[\]]", " ", text.lower())
    cleaned = re.sub(r"[^a-z0-9\u0900-\u097f]+", " ", stripped).strip()
    return re.sub(r"\s+", " ", cleaned)


def normalize_option_text(text: str) -> str:
    """Normalize option text for uniqueness checks while preserving signs and math operators (+, -, /, ^, .)."""
    stripped = re.sub(r"\$\$?|\\[\(\)\[\]]", " ", text.lower())
    return re.sub(r"\s+", " ", stripped).strip()


def compute_normalized_text_hash(text: str) -> str:
    norm = normalize_question_text(text)
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()


def compute_text_embedding(text: str, dims: int = 128) -> list[float]:
    """Deterministic L2-normalized feature-hashing vector over word & character n-grams."""
    norm = normalize_question_text(text)
    vec = [0.0] * dims
    if not norm:
        return vec

    words = norm.split()
    tokens: list[str] = list(words)
    for idx in range(len(words) - 1):
        tokens.append(f"{words[idx]}_{words[idx + 1]}")
    compact = norm.replace(" ", "_")
    for idx in range(max(0, len(compact) - 3)):
        tokens.append(compact[idx : idx + 4])

    for tok in tokens:
        digest = hashlib.blake2b(tok.encode("utf-8"), digest_size=8).digest()
        bucket = int.from_bytes(digest[:4], "little") % dims
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[bucket] += sign

    norm_sq = sum(v * v for v in vec)
    if norm_sq <= 0:
        return vec
    inv = 1.0 / math.sqrt(norm_sq)
    return [round(v * inv, 6) for v in vec]


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    return float(sum(x * y for x, y in zip(a, b)))


def is_option_position_sensitive(option_text: str) -> bool:
    low = option_text.strip().lower()
    return any(pat in low for pat in POSITION_SENSITIVE_PATTERNS)


class QuestionOptionInput(BaseModel):
    option_key: str = Field(..., min_length=1, max_length=8)
    option_text: str = Field(..., min_length=1, max_length=4000)
    is_correct: bool = False
    is_position_sensitive: bool | None = None


class QuestionGroupInput(BaseModel):
    group_type: Literal["passage", "case_study", "di_set", "lr_set", "diagram"]
    title: str = Field(..., min_length=2, max_length=240)
    stimulus_text: str = Field(..., min_length=10, max_length=12000)
    stimulus_data: dict[str, Any] | None = None
    language: str = "en"


class QuestionCreateInput(BaseModel):
    examination_code: str = Field(..., min_length=2, max_length=48)
    subject_code: str = Field(..., min_length=1, max_length=64)
    chapter_code: str | None = Field(None, max_length=80)
    chapter_name: str | None = Field(None, max_length=200)
    topic_code: str | None = Field(None, max_length=80)
    topic_name: str | None = Field(None, max_length=220)
    question_type: QUESTION_TYPE_ENUM
    language: str = Field("en", min_length=2, max_length=16)
    question_text: str = Field(..., min_length=8, max_length=8000)
    options: list[QuestionOptionInput] = Field(default_factory=list)
    correct_answer: dict[str, Any]
    detailed_solution: str = Field(..., min_length=5, max_length=12000)
    solution_steps: list[str] = Field(default_factory=list)
    diagram_table_data: dict[str, Any] | None = None
    max_marks: float = Field(4.0, gt=0, le=20)
    negative_marks: float = Field(1.0, ge=0, le=10)
    partial_marking_rules: dict[str, Any] | None = None
    expected_time_seconds: int = Field(90, ge=10, le=1200)
    ai_estimated_difficulty: Literal["easy", "medium", "hard"] = "medium"
    provenance: Literal["ai", "human", "licensed", "import", "template"] = "human"
    generation_model: str | None = None
    source_reference: str | None = Field(None, max_length=500)
    source_dated_at: str | None = Field(None, max_length=32)
    licensing_status: Literal["original_ai", "original_authored", "licensed", "authorized_import"] = "original_authored"
    group_id: int | None = None
    group: QuestionGroupInput | None = None

    @model_validator(mode="after")
    def validate_options_vs_type(self) -> "QuestionCreateInput":
        mcq_types = {
            "single_mcq",
            "multiple_mcq",
            "assertion_reason",
            "statement_based",
            "match_following",
            "passage_comprehension",
            "case_study",
            "di_set",
            "lr_set",
            "diagram_based",
            "graph_based",
        }
        if self.question_type in mcq_types and len(self.options) == 0:
            # Allow non-option numerical stems only for numerical / tita
            if self.question_type not in {"di_set", "lr_set", "passage_comprehension", "case_study", "diagram_based", "graph_based"}:
                raise ValueError(f"Question type '{self.question_type}' requires answer options.")
        if self.options:
            keys = [o.option_key.strip().upper() for o in self.options]
            if len(keys) != len(set(keys)):
                raise ValueError("Duplicate option keys are not permitted.")
            norms = [normalize_option_text(o.option_text) for o in self.options]
            if len(norms) != len(set(norms)):
                raise ValueError("Duplicate answer option texts detected.")
        return self


def find_duplicate_question(
    session: Session,
    *,
    examination_id: int,
    question_text: str,
    similarity_threshold: float = 0.88,
) -> tuple[Question | None, str | None, float]:
    """Check exact hash first, then semantic embedding cosine similarity within same exam."""
    q_hash = compute_normalized_text_hash(question_text)
    exact = session.scalar(
        select(Question).where(
            Question.examination_id == examination_id,
            Question.normalized_text_hash == q_hash,
            Question.is_active.is_(True),
        )
    )
    if exact is not None:
        return exact, "exact_hash", 1.0

    new_vec = compute_text_embedding(question_text)
    candidates = session.scalars(
        select(Question).where(
            Question.examination_id == examination_id,
            Question.is_active.is_(True),
            Question.embedding_json.is_not(None),
        )
    ).all()
    best_q: Question | None = None
    best_sim = 0.0
    for cand in candidates:
        try:
            cand_vec = json.loads(cand.embedding_json or "[]")
        except ValueError:
            continue
        sim = cosine_similarity(new_vec, cand_vec)
        if sim > best_sim:
            best_sim = sim
            best_q = cand

    if best_q is not None and best_sim >= similarity_threshold:
        return best_q, "semantic_similarity", round(best_sim, 4)
    return None, None, round(best_sim, 4)


def _resolve_hierarchy_ids(
    session: Session,
    payload: QuestionCreateInput,
) -> tuple[StudioExamination, Subject, Chapter, Topic | None]:
    exam = session.scalar(select(StudioExamination).where(StudioExamination.code == payload.examination_code))
    if exam is None:
        raise ValueError(f"Unknown examination '{payload.examination_code}'.")

    subj = session.scalar(
        select(Subject).where(
            Subject.examination_id == exam.id,
            Subject.code == payload.subject_code,
        )
    )
    if subj is None:
        raise ValueError(f"Unknown subject '{payload.subject_code}' for '{payload.examination_code}'.")

    ch: Chapter | None = None
    if payload.chapter_code:
        ch = session.scalar(select(Chapter).where(Chapter.subject_id == subj.id, Chapter.code == payload.chapter_code))
    if ch is None and payload.chapter_name:
        ch = session.scalar(
            select(Chapter).where(
                Chapter.subject_id == subj.id,
                func.lower(Chapter.name) == payload.chapter_name.strip().lower(),
            )
        )
    if ch is None:
        # Fallback to first chapter under subject, or create cleanly if specified
        if payload.chapter_name:
            slug = re.sub(r"[^a-z0-9]+", "_", f"{subj.code}_{payload.chapter_name}".lower()).strip("_")[:80]
            ch = Chapter(subject_id=subj.id, code=slug, name=payload.chapter_name.strip(), is_official=False)
            session.add(ch)
            session.flush()
        else:
            ch = session.scalar(select(Chapter).where(Chapter.subject_id == subj.id).order_by(Chapter.id.asc()))
    if ch is None:
        raise ValueError(f"No syllabus chapter found for '{payload.examination_code}/{payload.subject_code}'.")

    topic: Topic | None = None
    if payload.topic_code:
        topic = session.scalar(select(Topic).where(Topic.chapter_id == ch.id, Topic.code == payload.topic_code))
    elif payload.topic_name:
        topic = session.scalar(
            select(Topic).where(Topic.chapter_id == ch.id, func.lower(Topic.name) == payload.topic_name.strip().lower())
        )
        if topic is None:
            t_slug = re.sub(r"[^a-z0-9]+", "_", payload.topic_name.lower()).strip("_")[:80] or "topic"
            topic = Topic(chapter_id=ch.id, code=t_slug, name=payload.topic_name.strip())
            session.add(topic)
            session.flush()

    return exam, subj, ch, topic


def create_question_record(
    session: Session,
    payload: QuestionCreateInput,
    *,
    validation_status: str = "pending",
    similarity_threshold: float = 0.88,
    actor: str = "system",
) -> dict[str, Any]:
    """Create a question in ts_questions after duplicate detection; never auto-validates untrusted AI output."""
    if payload.provenance == "ai" and validation_status == "validated":
        # Phase 3 validation engine must promote AI questions, never direct creation
        validation_status = "pending"

    exam, subj, ch, topic = _resolve_hierarchy_ids(session, payload)
    dup, dup_reason, dup_score = find_duplicate_question(
        session,
        examination_id=exam.id,
        question_text=payload.question_text,
        similarity_threshold=similarity_threshold,
    )
    if dup is not None:
        raise ValueError(
            f"Duplicate question rejected ({dup_reason}, similarity={dup_score}) matching '{dup.public_uid}'."
        )

    group_id = payload.group_id
    if group_id is None and payload.group is not None:
        grp = QuestionGroup(
            examination_id=exam.id,
            subject_id=subj.id,
            group_type=payload.group.group_type,
            title=payload.group.title.strip(),
            stimulus_text=payload.group.stimulus_text.strip(),
            stimulus_data_json=json.dumps(payload.group.stimulus_data) if payload.group.stimulus_data else None,
            language=payload.group.language,
        )
        session.add(grp)
        session.flush()
        group_id = grp.id

    q_hash = compute_normalized_text_hash(payload.question_text)
    embedding = compute_text_embedding(payload.question_text)
    q = Question(
        public_uid=f"q_{uuid.uuid4().hex[:14]}",
        examination_id=exam.id,
        subject_id=subj.id,
        chapter_id=ch.id,
        topic_id=topic.id if topic else None,
        group_id=group_id,
        question_type=payload.question_type,
        language=payload.language,
        question_text=payload.question_text.strip(),
        diagram_table_json=json.dumps(payload.diagram_table_data) if payload.diagram_table_data else None,
        correct_answer_json=json.dumps(payload.correct_answer),
        detailed_solution=payload.detailed_solution.strip(),
        solution_steps_json=json.dumps(payload.solution_steps) if payload.solution_steps else None,
        max_marks=payload.max_marks,
        negative_marks=payload.negative_marks,
        partial_marking_rules_json=json.dumps(payload.partial_marking_rules) if payload.partial_marking_rules else None,
        expected_time_seconds=payload.expected_time_seconds,
        ai_estimated_difficulty=payload.ai_estimated_difficulty,
        empirical_difficulty=None,  # Kept strictly separate from AI estimate until attempted
        provenance=payload.provenance,
        generation_model=payload.generation_model,
        source_reference=payload.source_reference,
        source_dated_at=payload.source_dated_at,
        licensing_status=payload.licensing_status,
        validation_status=validation_status,
        normalized_text_hash=q_hash,
        embedding_json=json.dumps(embedding),
        version_number=1,
    )
    session.add(q)
    session.flush()

    for idx, opt in enumerate(payload.options):
        pos_sens = (
            opt.is_position_sensitive
            if opt.is_position_sensitive is not None
            else is_option_position_sensitive(opt.option_text)
        )
        session.add(
            QuestionOption(
                question_id=q.id,
                option_key=opt.option_key.strip().upper(),
                option_text=opt.option_text.strip(),
                is_correct=opt.is_correct,
                is_position_sensitive=pos_sens,
                display_order=idx,
            )
        )

    session.add(
        AuditLog(
            actor_role=actor,
            action="create_question",
            resource_type="question",
            resource_id=q.public_uid,
            metadata_json=json.dumps(
                {"exam": exam.code, "provenance": q.provenance, "validation_status": q.validation_status}
            ),
        )
    )
    session.commit()
    return serialize_question(session, q.id)


def _build_serialized_question(
    q: Question,
    *,
    exam: StudioExamination | None,
    subj: Subject | None,
    ch: Chapter | None,
    topic: Topic | None,
    grp: QuestionGroup | None,
    include_answers: bool,
) -> dict[str, Any]:
    opts = sorted(q.options, key=lambda o: o.display_order)
    item: dict[str, Any] = {
        "id": q.id,
        "public_uid": q.public_uid,
        "examination_code": exam.code if exam else "",
        "subject_code": subj.code if subj else "",
        "subject_name": subj.name if subj else "",
        "chapter_code": ch.code if ch else "",
        "chapter_name": ch.name if ch else "",
        "topic_name": topic.name if topic else None,
        "question_type": q.question_type,
        "language": q.language,
        "question_text": q.question_text,
        "diagram_table_data": json.loads(q.diagram_table_json) if q.diagram_table_json else None,
        "options": [
            {
                "option_key": o.option_key,
                "option_text": o.option_text,
                "is_position_sensitive": o.is_position_sensitive,
                **({"is_correct": o.is_correct} if include_answers else {}),
            }
            for o in opts
        ],
        "group": (
            {
                "id": grp.id,
                "group_type": grp.group_type,
                "title": grp.title,
                "stimulus_text": grp.stimulus_text,
                "stimulus_data": json.loads(grp.stimulus_data_json) if grp.stimulus_data_json else None,
            }
            if grp
            else None
        ),
        "max_marks": q.max_marks,
        "negative_marks": q.negative_marks,
        "partial_marking_rules": json.loads(q.partial_marking_rules_json) if q.partial_marking_rules_json else None,
        "expected_time_seconds": q.expected_time_seconds,
        "ai_estimated_difficulty": q.ai_estimated_difficulty,
        "empirical_difficulty": q.empirical_difficulty,
        "usage_count": q.usage_count,
        "reported_error_count": q.reported_error_count,
        "provenance": q.provenance,
        "generation_model": q.generation_model,
        "source_reference": q.source_reference,
        "source_dated_at": q.source_dated_at,
        "licensing_status": q.licensing_status,
        "validation_status": q.validation_status,
        "version_number": q.version_number,
        "created_at": q.created_at.isoformat() if q.created_at else None,
    }
    if include_answers:
        item["correct_answer"] = json.loads(q.correct_answer_json)
        item["detailed_solution"] = q.detailed_solution
        item["solution_steps"] = json.loads(q.solution_steps_json) if q.solution_steps_json else []
    return item


def serialize_questions_map(
    session: Session,
    question_ids: list[int],
    include_answers: bool = True,
) -> dict[int, dict[str, Any]]:
    """Batch-load and serialize questions without N+1 queries over remote Postgres."""
    if not question_ids:
        return {}
    if len(question_ids) > 128:
        # Bound temporary ORM objects and query parameters for long notebooks.
        out = {}
        for offset in range(0, len(question_ids), 128):
            out.update(serialize_questions_map(session, question_ids[offset:offset + 128], include_answers))
        return out
    rows = session.scalars(
        select(Question)
        .options(joinedload(Question.options))
        .where(Question.id.in_(question_ids))
    ).unique().all()
    if not rows:
        return {}

    exam_ids = {q.examination_id for q in rows}
    subj_ids = {q.subject_id for q in rows}
    ch_ids = {q.chapter_id for q in rows}
    topic_ids = {q.topic_id for q in rows if q.topic_id}
    group_ids = {q.group_id for q in rows if q.group_id}

    exams = {e.id: e for e in session.scalars(select(StudioExamination).where(StudioExamination.id.in_(exam_ids))).all()}
    subjs = {s.id: s for s in session.scalars(select(Subject).where(Subject.id.in_(subj_ids))).all()}
    chs = {c.id: c for c in session.scalars(select(Chapter).where(Chapter.id.in_(ch_ids))).all()}
    topics = (
        {t.id: t for t in session.scalars(select(Topic).where(Topic.id.in_(topic_ids))).all()}
        if topic_ids
        else {}
    )
    groups = (
        {g.id: g for g in session.scalars(select(QuestionGroup).where(QuestionGroup.id.in_(group_ids))).all()}
        if group_ids
        else {}
    )

    return {
        q.id: _build_serialized_question(
            q,
            exam=exams.get(q.examination_id),
            subj=subjs.get(q.subject_id),
            ch=chs.get(q.chapter_id),
            topic=topics.get(q.topic_id) if q.topic_id else None,
            grp=groups.get(q.group_id) if q.group_id else None,
            include_answers=include_answers,
        )
        for q in rows
    }


def serialize_question(session: Session, question_id: int, include_answers: bool = True) -> dict[str, Any]:
    q = session.scalar(
        select(Question)
        .options(joinedload(Question.options))
        .where(Question.id == question_id)
    )
    if q is None:
        raise ValueError(f"Question #{question_id} not found.")
    return _build_serialized_question(
        q,
        exam=session.get(StudioExamination, q.examination_id),
        subj=session.get(Subject, q.subject_id),
        ch=session.get(Chapter, q.chapter_id),
        topic=session.get(Topic, q.topic_id) if q.topic_id else None,
        grp=session.get(QuestionGroup, q.group_id) if q.group_id else None,
        include_answers=include_answers,
    )


def update_question_with_version(
    session: Session,
    question_id: int,
    *,
    question_text: str | None = None,
    detailed_solution: str | None = None,
    correct_answer: dict[str, Any] | None = None,
    max_marks: float | None = None,
    negative_marks: float | None = None,
    ai_estimated_difficulty: str | None = None,
    actor: str = "admin",
) -> dict[str, Any]:
    q = session.get(Question, question_id)
    if q is None:
        raise ValueError(f"Question #{question_id} not found.")

    snapshot = {
        "version_number": q.version_number,
        "question_text": q.question_text,
        "correct_answer_json": q.correct_answer_json,
        "detailed_solution": q.detailed_solution,
    }
    if question_text is not None:
        q.question_text = question_text.strip()
        q.normalized_text_hash = compute_normalized_text_hash(q.question_text)
        q.embedding_json = json.dumps(compute_text_embedding(q.question_text))
    if detailed_solution is not None:
        q.detailed_solution = detailed_solution.strip()
    if correct_answer is not None:
        q.correct_answer_json = json.dumps(correct_answer)
    if max_marks is not None:
        q.max_marks = max_marks
    if negative_marks is not None:
        q.negative_marks = negative_marks
    if ai_estimated_difficulty in {"easy", "medium", "hard"}:
        q.ai_estimated_difficulty = ai_estimated_difficulty

    q.version_number += 1
    q.validation_status = "pending"  # Must be re-validated after edit
    session.add(
        AuditLog(
            actor_role=actor,
            action="question_version_updated",
            resource_type="question",
            resource_id=q.public_uid,
            metadata_json=json.dumps({"previous": snapshot, "new_version": q.version_number}),
        )
    )
    session.commit()
    return serialize_question(session, q.id)


def search_questions(
    session: Session,
    *,
    examination_code: str | None = None,
    subject_code: str | None = None,
    chapter_code: str | None = None,
    difficulty: str | None = None,
    question_type: str | None = None,
    validation_status: str | None = None,
    provenance: str | None = None,
    language: str | None = None,
    query_text: str | None = None,
    page: int = 1,
    page_size: int = 25,
) -> dict[str, Any]:
    q = (
        select(Question)
        .join(StudioExamination, StudioExamination.id == Question.examination_id)
        .join(Subject, Subject.id == Question.subject_id)
        .join(Chapter, Chapter.id == Question.chapter_id)
        .where(Question.is_active.is_(True))
    )
    if examination_code:
        q = q.where(StudioExamination.code == examination_code)
    if subject_code:
        q = q.where(Subject.code == subject_code)
    if chapter_code:
        q = q.where(Chapter.code == chapter_code)
    if difficulty:
        q = q.where(Question.ai_estimated_difficulty == difficulty.lower())
    if question_type:
        q = q.where(Question.question_type == question_type)
    if validation_status:
        q = q.where(Question.validation_status == validation_status)
    if provenance:
        q = q.where(Question.provenance == provenance)
    if language:
        q = q.where(Question.language == language)
    if query_text and query_text.strip():
        like = f"%{query_text.strip()}%"
        q = q.where(or_(Question.question_text.ilike(like), Question.public_uid.ilike(like)))

    total = session.scalar(select(func.count()).select_from(q.subquery())) or 0
    rows = session.scalars(
        q.order_by(Question.id.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()

    return {
        "total": int(total),
        "page": page,
        "page_size": page_size,
        "items": [serialize_question(session, r.id) for r in rows],
    }


def instantiate_template_question(
    template_text: str,
    variables: dict[str, tuple[int, int]],
    formula_expr: str,
    *,
    seed: int | None = None,
) -> tuple[str, float, dict[str, int]]:
    """Safely instantiate a numeric template question with bounded integer parameters."""
    rng = random.Random(seed)
    chosen = {k: rng.randint(lo, hi) for k, (lo, hi) in variables.items()}
    rendered = template_text.format(**chosen)
    # Restrict evaluation strictly to chosen integer variables and basic arithmetic
    allowed_names = {"__builtins__": {}}
    allowed_names.update(chosen)
    if re.search(r"[^0-9a-zA-Z_+\-*/().\s]", formula_expr):
        raise ValueError("Unsafe characters in template formula.")
    val = float(eval(formula_expr, allowed_names, {}))  # noqa: S307
    return rendered, round(val, 4), chosen
