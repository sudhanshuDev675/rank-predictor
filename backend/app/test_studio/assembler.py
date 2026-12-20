"""Deterministic Smart Test Assembly Engine for ExamRank Test Studio."""

from __future__ import annotations

import json
import random
import uuid
from dataclasses import dataclass
from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from backend.app.test_studio.ai_generator import (
    BaseLLMProvider,
    generate_question_batch,
)
from backend.app.test_studio.models import (
    AuditLog,
    Chapter,
    ExaminationPattern,
    Question,
    StudioExamination,
    Subject,
    TestBlueprint,
    TestPaper,
    TestQuestion,
    Topic,
)
from backend.app.test_studio.question_bank import serialize_question, serialize_questions_map
from backend.app.test_studio.schemas import QUESTION_TYPE_ENUM
from backend.app.test_studio.validator import validate_question

TEST_TYPE_ENUM = Literal[
    "chapter_wise",
    "topic_wise",
    "subject_wise",
    "full_mock",
    "custom_practice",
    "pyq_pattern",
    "revision",
    "weak_chapter",
    "mixed_subject",
    "daily_practice",
]


class UnverifiedPatternError(Exception):
    pass


class InsufficientQuestionsError(Exception):
    def __init__(self, message: str, shortage_report: dict[str, Any]) -> None:
        super().__init__(message)
        self.shortage_report = shortage_report


class DifficultyDistribution(BaseModel):
    easy_pct: int = Field(..., ge=0, le=100)
    medium_pct: int = Field(..., ge=0, le=100)
    hard_pct: int = Field(..., ge=0, le=100)

    @model_validator(mode="after")
    def validate_sum_100(self) -> "DifficultyDistribution":
        total = self.easy_pct + self.medium_pct + self.hard_pct
        if total != 100:
            raise ValueError(f"Custom difficulty percentages must total 100% (got {total}%).")
        return self


class TestAssembleRequest(BaseModel):
    examination_code: str = Field(..., min_length=2, max_length=48)
    exam_year: int | None = Field(None, ge=2024, le=2032)
    title: str = Field(..., min_length=3, max_length=200)
    test_type: TEST_TYPE_ENUM = "custom_practice"
    mode: Literal["official_pattern", "custom_practice"] = "custom_practice"
    subject_codes: list[str] = Field(default_factory=list)
    chapter_codes: list[str] = Field(default_factory=list)
    topic_codes: list[str] = Field(default_factory=list)
    question_count: int = Field(20, ge=5, le=220)
    question_types: list[QUESTION_TYPE_ENUM] = Field(default_factory=lambda: ["single_mcq"])
    difficulty: Literal["easy", "medium", "hard", "mixed", "custom"] = "mixed"
    difficulty_distribution: DifficultyDistribution | None = None
    duration_minutes: int = Field(45, ge=5, le=480)
    marks_per_question: float = Field(4.0, gt=0, le=20)
    negative_marks: float = Field(1.0, ge=0, le=10)
    language: str = Field("en", min_length=2, max_length=16)
    is_demo: bool = False
    avoid_repeats: bool = True
    allow_ai_fallback: bool = False
    allow_partial: bool = False
    shuffle_seed: int | None = None
    idempotency_key: str | None = Field(None, max_length=120)

    @model_validator(mode="after")
    def validate_difficulty(self) -> "TestAssembleRequest":
        if self.difficulty == "custom" and self.difficulty_distribution is None:
            raise ValueError("difficulty_distribution is required when difficulty='custom'.")
        return self


@dataclass
class SectionPlan:
    section_name: str
    subject_id: int
    subject_code: str
    target_count: int
    question_types: list[str]
    marks_per_question: float
    negative_marks: float
    partial_marking_rules: dict[str, Any] | None


def compute_difficulty_counts(
    total: int,
    difficulty: str,
    dist: DifficultyDistribution | None,
) -> dict[str, int]:
    if difficulty == "easy":
        return {"easy": total, "medium": 0, "hard": 0}
    if difficulty == "medium":
        return {"easy": 0, "medium": total, "hard": 0}
    if difficulty == "hard":
        return {"easy": 0, "medium": 0, "hard": total}
    if difficulty == "custom" and dist is not None:
        e = (total * dist.easy_pct) // 100
        m = (total * dist.medium_pct) // 100
        h = total - e - m
        return {"easy": e, "medium": m, "hard": h}
    # Mixed default: 30% easy, 50% medium, 20% hard
    e = (total * 30) // 100
    m = (total * 50) // 100
    h = total - e - m
    return {"easy": e, "medium": m, "hard": h}


def _seen_question_ids_for_user(session: Session, user_id: int | None) -> set[int]:
    if user_id is None:
        return set()
    rows = session.scalars(
        select(TestQuestion.question_id)
        .join(TestPaper, TestPaper.id == TestQuestion.test_paper_id)
        .where(TestPaper.user_id == user_id)
    ).all()
    return {int(r) for r in rows}


def _retrieve_verified_candidates(
    session: Session,
    *,
    examination_id: int,
    subject_id: int,
    chapter_ids: list[int],
    topic_ids: list[int],
    question_types: list[str],
    difficulty: str,
    language: str,
    exclude_ids: set[int],
    limit: int,
) -> list[Question]:
    q = (
        select(Question)
        .where(
            Question.examination_id == examination_id,
            Question.subject_id == subject_id,
            Question.is_active.is_(True),
            Question.validation_status == "validated",
            Question.language == language,
            Question.ai_estimated_difficulty == difficulty,
        )
    )
    if chapter_ids:
        q = q.where(Question.chapter_id.in_(chapter_ids))
    if topic_ids:
        q = q.where(Question.topic_id.in_(topic_ids))
    if question_types:
        q = q.where(Question.question_type.in_(question_types))
    if exclude_ids:
        q = q.where(~Question.id.in_(exclude_ids))

    # Prioritize reusable questions with lower usage_count for diversity
    return list(
        session.scalars(q.order_by(Question.usage_count.asc(), Question.id.asc()).limit(limit)).all()
    )


def _group_contiguous_sort(items: list[tuple[SectionPlan, Question]]) -> list[tuple[SectionPlan, Question]]:
    """Ensure questions sharing a passage/DI/LR group_id appear contiguously inside each section."""
    ordered: list[tuple[SectionPlan, Question]] = []
    seen_groups: dict[tuple[str, int], list[tuple[SectionPlan, Question]]] = {}
    section_order: list[str] = []
    by_section: dict[str, list[tuple[SectionPlan, Question]]] = {}

    for sec, q in items:
        if sec.section_name not in by_section:
            section_order.append(sec.section_name)
            by_section[sec.section_name] = []
        by_section[sec.section_name].append((sec, q))

    for sec_name in section_order:
        emitted: set[int] = set()
        sec_items = by_section[sec_name]
        for sec, q in sec_items:
            if q.id in emitted:
                continue
            if q.group_id is None:
                ordered.append((sec, q))
                emitted.add(q.id)
            else:
                siblings = [(s, x) for s, x in sec_items if x.group_id == q.group_id]
                for s, x in siblings:
                    if x.id not in emitted:
                        ordered.append((s, x))
                        emitted.add(x.id)
    return ordered


def assemble_test_paper(
    session: Session,
    payload: TestAssembleRequest,
    *,
    user_id: int | None = None,
    ai_provider: BaseLLMProvider | None = None,
    secondary_solver: BaseLLMProvider | None = None,
    actor: str = "system",
) -> dict[str, Any]:
    """Deterministically assemble a verified test paper, never silently dropping question counts."""
    exam = session.scalar(select(StudioExamination).where(StudioExamination.code == payload.examination_code))
    if exam is None:
        raise ValueError(f"Unknown examination '{payload.examination_code}'.")

    subjects = {
        s.code: s
        for s in session.scalars(
            select(Subject).where(Subject.examination_id == exam.id).order_by(Subject.display_order.asc())
        ).all()
    }
    if not subjects:
        raise ValueError(f"No subjects configured for '{payload.examination_code}'.")

    pattern_row: ExaminationPattern | None = None
    section_plans: list[SectionPlan] = []
    is_official_eligible = False

    if payload.mode == "official_pattern":
        pat_q = (
            select(ExaminationPattern)
            .where(
                ExaminationPattern.examination_id == exam.id,
                ExaminationPattern.verification_status == "verified",
            )
            .order_by(ExaminationPattern.exam_year.desc(), ExaminationPattern.id.desc())
        )
        if payload.exam_year is not None:
            pat_q = pat_q.where(ExaminationPattern.exam_year == payload.exam_year)
        pattern_row = session.scalar(pat_q)
        if pattern_row is None:
            raise UnverifiedPatternError(
                f"Official-Pattern Mode is locked for '{payload.examination_code}': no administrator-verified "
                "official examination pattern is approved yet. Switch to Custom Practice Mode or verify the pattern in Admin."
            )

        is_official_eligible = True
        duration_minutes = pattern_row.duration_minutes
        raw_sections = json.loads(pattern_row.sections_json or "[]")
        for rs in raw_sections:
            subj = subjects.get(rs["subject_code"])
            if subj is None:
                continue
            section_plans.append(
                SectionPlan(
                    section_name=rs["name"],
                    subject_id=subj.id,
                    subject_code=subj.code,
                    target_count=int(rs["compulsory_questions"]),
                    question_types=list(rs["question_types"]),
                    marks_per_question=float(rs["marks_per_question"]),
                    negative_marks=float(rs["negative_marks"]),
                    partial_marking_rules=rs.get("partial_marking"),
                )
            )
    else:
        duration_minutes = payload.duration_minutes
        target_subjects = [subjects[c] for c in payload.subject_codes if c in subjects]
        if payload.subject_codes and not target_subjects:
            raise ValueError(f"None of the requested subjects {payload.subject_codes} belong to '{exam.code}'.")
        if not target_subjects:
            target_subjects = list(subjects.values())

        base_cnt = payload.question_count // len(target_subjects)
        rem = payload.question_count % len(target_subjects)
        for idx, subj in enumerate(target_subjects):
            cnt = base_cnt + (1 if idx < rem else 0)
            if cnt == 0:
                continue
            section_plans.append(
                SectionPlan(
                    section_name=subj.name,
                    subject_id=subj.id,
                    subject_code=subj.code,
                    target_count=cnt,
                    question_types=list(payload.question_types),
                    marks_per_question=payload.marks_per_question,
                    negative_marks=payload.negative_marks,
                    partial_marking_rules=None,
                )
            )

    # Resolve optional chapter & topic filters scoped strictly to this examination (and per subject)
    chapter_rows: list[Chapter] = []
    if payload.chapter_codes:
        chapter_rows = list(
            session.scalars(
                select(Chapter)
                .join(Subject, Subject.id == Chapter.subject_id)
                .where(
                    Subject.examination_id == exam.id,
                    Chapter.code.in_(payload.chapter_codes),
                )
            ).all()
        )
        if not chapter_rows:
            raise ValueError(
                f"Requested chapter filter {payload.chapter_codes} does not belong to '{exam.code}'."
            )

    topic_rows: list[Topic] = []
    if payload.topic_codes:
        topic_rows = list(
            session.scalars(
                select(Topic)
                .join(Chapter, Chapter.id == Topic.chapter_id)
                .join(Subject, Subject.id == Chapter.subject_id)
                .where(
                    Subject.examination_id == exam.id,
                    Topic.code.in_(payload.topic_codes),
                )
            ).all()
        )
        if not topic_rows:
            raise ValueError(
                f"Requested topic filter {payload.topic_codes} does not belong to '{exam.code}'."
            )

    chapter_ids_by_subject: dict[int, list[int]] = {}
    for ch in chapter_rows:
        chapter_ids_by_subject.setdefault(ch.subject_id, []).append(ch.id)

    # If chapter_codes was requested without narrowing subject_codes in custom mode, scope sections to matching subjects only
    if chapter_rows and not payload.subject_codes and payload.mode != "official_pattern":
        matching_subject_ids = set(chapter_ids_by_subject.keys())
        filtered_plans = [sp for sp in section_plans if sp.subject_id in matching_subject_ids]
        if filtered_plans:
            # Rebalance target question counts across matching subjects so requested count is preserved
            total_req = sum(sp.target_count for sp in section_plans)
            base_c = total_req // len(filtered_plans)
            rem_c = total_req % len(filtered_plans)
            for idx, sp in enumerate(filtered_plans):
                sp.target_count = base_c + (1 if idx < rem_c else 0)
            section_plans = filtered_plans

    all_topic_ids = [t.id for t in topic_rows]
    exclude_ids = _seen_question_ids_for_user(session, user_id) if payload.avoid_repeats else set()
    selected_pairs: list[tuple[SectionPlan, Question]] = []
    shortages: list[dict[str, Any]] = []

    for sec in section_plans:
        sec_chapter_ids = (
            chapter_ids_by_subject.get(sec.subject_id, []) if chapter_rows else []
        )
        if chapter_rows and not sec_chapter_ids:
            shortages.append(
                {
                    "section": sec.section_name,
                    "difficulty": payload.difficulty,
                    "requested": sec.target_count,
                    "retrieved": 0,
                    "deficit": sec.target_count,
                }
            )
            continue

        diff_targets = compute_difficulty_counts(sec.target_count, payload.difficulty, payload.difficulty_distribution)
        sec_selected: list[Question] = []

        for diff_label, need in diff_targets.items():
            if need <= 0:
                continue

            found = _retrieve_verified_candidates(
                session,
                examination_id=exam.id,
                subject_id=sec.subject_id,
                chapter_ids=sec_chapter_ids,
                topic_ids=all_topic_ids,
                question_types=sec.question_types,
                difficulty=diff_label,
                language=payload.language,
                exclude_ids=exclude_ids,
                limit=need,
            )
            for q in found:
                sec_selected.append(q)
                exclude_ids.add(q.id)

            still_needed = need - len(found)
            # If user enabled AI generation fallback when bank lacks validated items
            if still_needed > 0 and payload.allow_ai_fallback and ai_provider is not None:
                while still_needed > 0:
                    batch_n = min(still_needed, 6)
                    gen = generate_question_batch(
                        session,
                        examination_code=exam.code,
                        subject_code=sec.subject_code,
                        chapter_code=payload.chapter_codes[0] if payload.chapter_codes else None,
                        topic_code=payload.topic_codes[0] if payload.topic_codes else None,
                        question_types=sec.question_types,
                        difficulty=diff_label,  # type: ignore[arg-type]
                        language=payload.language,
                        batch_size=batch_n,
                        max_marks=sec.marks_per_question,
                        negative_marks=sec.negative_marks,
                        provider_override=ai_provider,
                        user_id=user_id,
                        actor=actor,
                    )
                    newly_validated = 0
                    for uid in gen["question_uids"]:
                        q_obj = session.scalar(select(Question).where(Question.public_uid == uid))
                        if q_obj is None:
                            continue
                        vres = validate_question(session, q_obj.id, secondary_solver=secondary_solver, actor=actor)
                        if vres["validation_status"] == "validated":
                            sec_selected.append(q_obj)
                            exclude_ids.add(q_obj.id)
                            newly_validated += 1
                            still_needed -= 1
                    if newly_validated == 0:
                        break

            # Fallback across other difficulties ONLY in mixed custom mode
            if still_needed > 0 and payload.difficulty == "mixed":
                for alt_diff in ("medium", "easy", "hard"):
                    if alt_diff == diff_label or still_needed <= 0:
                        continue
                    extra = _retrieve_verified_candidates(
                        session,
                        examination_id=exam.id,
                        subject_id=sec.subject_id,
                        chapter_ids=sec_chapter_ids,
                        topic_ids=all_topic_ids,
                        question_types=sec.question_types,
                        difficulty=alt_diff,
                        language=payload.language,
                        exclude_ids=exclude_ids,
                        limit=still_needed,
                    )
                    for q in extra:
                        sec_selected.append(q)
                        exclude_ids.add(q.id)
                        still_needed -= 1

            if still_needed > 0:
                shortages.append(
                    {
                        "section": sec.section_name,
                        "subject_code": sec.subject_code,
                        "difficulty": diff_label,
                        "requested": need,
                        "available": need - still_needed,
                        "shortage": still_needed,
                    }
                )

        if payload.shuffle_seed is not None:
            random.Random(payload.shuffle_seed).shuffle(sec_selected)
        for q in sec_selected:
            selected_pairs.append((sec, q))

    total_requested = sum(s.target_count for s in section_plans)
    total_assembled = len(selected_pairs)

    if shortages and not payload.allow_partial:
        raise InsufficientQuestionsError(
            f"Insufficient verified questions: assembled {total_assembled} of {total_requested} requested questions.",
            shortage_report={
                "total_requested": total_requested,
                "total_available": total_assembled,
                "shortages": shortages,
            },
        )

    if total_assembled == 0:
        raise InsufficientQuestionsError(
            "Zero validated questions matched the requested exam/subject/chapter filters.",
            shortage_report={"total_requested": total_requested, "total_available": 0, "shortages": shortages},
        )

    ordered_pairs = _group_contiguous_sort(selected_pairs)
    total_max_marks = round(sum(sec.marks_per_question for sec, _ in ordered_pairs), 2)
    status = "partial" if shortages else "ready"

    bp = TestBlueprint(
        user_id=user_id,
        examination_id=exam.id,
        pattern_id=pattern_row.id if pattern_row else None,
        title=payload.title.strip(),
        test_type=payload.test_type,
        mode=payload.mode,
        config_json=payload.model_dump_json(),
    )
    session.add(bp)
    session.flush()

    paper = TestPaper(
        public_uid=f"tp_{uuid.uuid4().hex[:14]}",
        blueprint_id=bp.id,
        user_id=user_id,
        examination_id=exam.id,
        title=payload.title.strip(),
        mode=payload.mode,
        test_type=payload.test_type,
        is_demo=payload.is_demo,
        is_official_pattern_eligible=is_official_eligible and not shortages,
        total_questions=total_assembled,
        maximum_marks=total_max_marks,
        duration_minutes=duration_minutes,
        language=payload.language,
        status=status,
        shortage_report_json=json.dumps({"total_requested": total_requested, "shortages": shortages}) if shortages else None,
    )
    session.add(paper)
    session.flush()

    for idx, (sec, q) in enumerate(ordered_pairs, start=1):
        effective_neg = (
            0.0
            if (exam.code.startswith("gate_") and q.question_type in ("multiple_mcq", "numerical"))
            else sec.negative_marks
        )
        session.add(
            TestQuestion(
                test_paper_id=paper.id,
                question_id=q.id,
                section_name=sec.section_name,
                question_number=idx,
                max_marks=sec.marks_per_question,
                negative_marks=effective_neg,
                partial_marking_rules_json=json.dumps(sec.partial_marking_rules) if sec.partial_marking_rules else None,
                display_order=idx,
            )
        )
        q.usage_count += 1

    session.add(
        AuditLog(
            actor_user_id=user_id,
            actor_role=actor,
            action="assemble_test_paper",
            resource_type="test_paper",
            resource_id=paper.public_uid,
            metadata_json=json.dumps({"mode": paper.mode, "total_questions": total_assembled, "status": status}),
        )
    )
    session.commit()
    return serialize_test_paper(session, paper.public_uid, include_answers=False)


def serialize_test_paper(
    session: Session,
    public_uid: str,
    *,
    include_answers: bool = False,
    shuffle_options_seed: int | None = None,
) -> dict[str, Any]:
    paper = session.scalar(select(TestPaper).where(TestPaper.public_uid == public_uid))
    if paper is None:
        raise ValueError(f"Test paper '{public_uid}' not found.")

    exam = session.get(StudioExamination, paper.examination_id)
    tq_rows = session.scalars(
        select(TestQuestion)
        .where(TestQuestion.test_paper_id == paper.id)
        .order_by(TestQuestion.display_order.asc(), TestQuestion.question_number.asc())
    ).all()

    q_map = serialize_questions_map(
        session,
        [int(tq.question_id) for tq in tq_rows],
        include_answers=include_answers,
    )
    questions_out: list[dict[str, Any]] = []
    for tq in tq_rows:
        q_dict = dict(q_map[tq.question_id])
        # Never shuffle options if any option is position-sensitive ("All of the above", "Both A and B", etc.)
        opts = q_dict["options"]
        if shuffle_options_seed is not None and opts and not any(o["is_position_sensitive"] for o in opts):
            rng = random.Random(shuffle_options_seed + tq.question_number)
            shuffled = list(opts)
            rng.shuffle(shuffled)
            q_dict["options"] = shuffled

        q_dict["test_question_id"] = tq.id
        q_dict["question_number"] = tq.question_number
        q_dict["section_name"] = tq.section_name
        q_dict["max_marks"] = tq.max_marks
        q_dict["negative_marks"] = tq.negative_marks
        questions_out.append(q_dict)

    return {
        "id": paper.id,
        "public_uid": paper.public_uid,
        "title": paper.title,
        "examination_code": exam.code if exam else "",
        "examination_name": exam.name if exam else "",
        "mode": paper.mode,
        "test_type": paper.test_type,
        "is_demo": paper.is_demo,
        "is_official_pattern_eligible": paper.is_official_pattern_eligible,
        "mode_notice": (
            "Official Pattern Mode — assembled against verified examination configuration."
            if paper.is_official_pattern_eligible
            else "Custom / Non-Official Practice Mode — not an official examination simulation."
        ),
        "total_questions": paper.total_questions,
        "maximum_marks": paper.maximum_marks,
        "duration_minutes": paper.duration_minutes,
        "language": paper.language,
        "status": paper.status,
        "shortage_report": json.loads(paper.shortage_report_json) if paper.shortage_report_json else None,
        "created_at": paper.created_at.isoformat() if paper.created_at else None,
        "questions": questions_out,
    }


def replace_question_in_paper(
    session: Session,
    *,
    paper_uid: str,
    test_question_id: int,
    actor: str = "student",
) -> dict[str, Any]:
    """Swap one question in a paper with another validated bank question from the same exam/subject."""
    paper = session.scalar(select(TestPaper).where(TestPaper.public_uid == paper_uid))
    if paper is None:
        raise ValueError(f"Test paper '{paper_uid}' not found.")

    tq = session.get(TestQuestion, test_question_id)
    if tq is None or tq.test_paper_id != paper.id:
        raise ValueError(f"Question slot #{test_question_id} not found in paper '{paper_uid}'.")

    old_q = session.get(Question, tq.question_id)
    assert old_q is not None

    existing_q_ids = {
        int(x)
        for x in session.scalars(select(TestQuestion.question_id).where(TestQuestion.test_paper_id == paper.id)).all()
    }
    replacement = session.scalar(
        select(Question)
        .where(
            Question.examination_id == paper.examination_id,
            Question.subject_id == old_q.subject_id,
            Question.question_type == old_q.question_type,
            Question.language == paper.language,
            Question.validation_status == "validated",
            Question.is_active.is_(True),
            ~Question.id.in_(existing_q_ids),
        )
        .order_by(Question.usage_count.asc(), Question.id.asc())
    )
    if replacement is None:
        raise ValueError("No alternative validated question available in the bank for this slot.")

    tq.question_id = replacement.id
    replacement.usage_count += 1
    session.add(
        AuditLog(
            actor_role=actor,
            action="replace_test_question",
            resource_type="test_paper",
            resource_id=paper.public_uid,
            metadata_json=json.dumps({"slot": tq.question_number, "old_q": old_q.public_uid, "new_q": replacement.public_uid}),
        )
    )
    session.commit()
    return serialize_test_paper(session, paper.public_uid, include_answers=False)
