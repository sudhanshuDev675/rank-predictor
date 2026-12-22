"""Online Mock Test Engine, Server-Side Marking/Scoring, Performance Analytics & AI Mistake Notebook."""

from __future__ import annotations

import json
import uuid
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.schemas import PredictRequest
from backend.app.test_studio.assembler import serialize_test_paper
from backend.app.test_studio.models import (
    Bookmark,
    Chapter,
    ChapterMastery,
    MistakeNotebookEntry,
    Question,
    StudioExamination,
    StudentAnswer,
    Subject,
    TestAnalytics,
    TestAttempt,
    TestBlueprint,
    TestPaper,
    TestQuestion,
    Topic,
)
from backend.app.test_studio.question_bank import serialize_questions_map
from backend.app.test_studio.subscriptions import (
    enforce_student_entitlement,
    finalize_daily_test_slot,
    record_analytics_event,
    release_daily_test_slot,
    reserve_daily_test_slot,
)


def _as_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def predict_indicative_rank_from_attempt(
    registry: Any,
    *,
    exam_code: str,
    total_score: float,
    subject_scores: dict[str, float] | None = None,
) -> dict[str, Any] | None:
    """Safely invoke existing ExamRegistry.predict using blueprint subjects/shifts/categories."""
    if registry is None:
        return None
    try:
        detail = registry.get_exam(exam_code)
        bp = detail.blueprint
        if not detail.model_ready or not bp.subjects or not bp.shifts or not bp.categories:
            return None
        scores_map: dict[str, float] = {}
        remaining = max(0.0, float(total_score))
        per_sub = round(remaining / len(bp.subjects), 2)
        for sub in bp.subjects:
            raw = (subject_scores or {}).get(sub.id, per_sub)
            scores_map[sub.id] = max(float(sub.min_marks), min(float(sub.max_marks), float(raw)))

        pred = registry.predict(
            exam_code,
            PredictRequest(
                subject_scores=scores_map,
                shift_id=bp.shifts[0].id,
                category_id=bp.categories[0].id,
            ),
        )
        air = pred["air_rank"]
        return {
            "is_indicative_practice_estimate": True,
            "exam_code": exam_code,
            "practice_score_used": round(total_score, 2),
            "expected_percentile": pred["predicted_percentile"],
            "expected_rank": air["expected"],
            "best_case_rank": air["optimistic"],
            "conservative_rank": air["conservative"],
            "disclaimer": "Hypothetical rank scenario derived from a full-pattern practice test score — NOT an official examination result.",
        }
    except Exception:
        return None


def score_question_response(
    q: Question,
    tq: TestQuestion,
    submitted: dict[str, Any] | None,
) -> tuple[bool | None, float, float, float]:
    """Deterministic server-side scoring returning (is_correct, marks_awarded, negative_deducted, partial_awarded)."""
    if not submitted:
        return None, 0.0, 0.0, 0.0

    sub_keys = [str(k).strip().upper() for k in (submitted.get("keys") or []) if str(k).strip()]
    sub_val_raw = submitted.get("value")
    sub_val_str = str(sub_val_raw).strip() if sub_val_raw is not None else ""

    if not sub_keys and sub_val_str == "":
        return None, 0.0, 0.0, 0.0

    expected = json.loads(q.correct_answer_json or "{}")
    exp_keys = {str(k).strip().upper() for k in (expected.get("keys") or [])}

    if q.question_type == "numerical":
        try:
            sv = float(sub_val_str)
            ev = float(str(expected.get("value", "")).strip())
            tol = float(expected.get("tolerance", 0.01) or 0.01)
            if abs(sv - ev) <= max(tol, 1e-6):
                return True, round(tq.max_marks, 4), 0.0, 0.0
            neg = round(tq.negative_marks, 4)
            return False, -neg, neg, 0.0
        except (ValueError, TypeError):
            neg = round(tq.negative_marks, 4)
            return False, -neg, neg, 0.0

    if q.question_type == "tita":
        norm_sub = sub_val_str.lower()
        accepted = [str(expected.get("value", "")).strip().lower()]
        accepted.extend(str(v).strip().lower() for v in (expected.get("accepted_values") or []))
        if norm_sub in [a for a in accepted if a]:
            return True, round(tq.max_marks, 4), 0.0, 0.0
        neg = round(tq.negative_marks, 4)
        return False, -neg, neg, 0.0

    if q.question_type == "multiple_mcq":
        sel_set = set(sub_keys)
        if not sel_set:
            return None, 0.0, 0.0, 0.0
        if sel_set == exp_keys:
            return True, round(tq.max_marks, 4), 0.0, 0.0
        if not sel_set.issubset(exp_keys):
            neg = round(tq.negative_marks, 4)
            return False, -neg, neg, 0.0
        # Subset with zero wrong options -> official JEE-Adv style partial marking
        partial_rules = json.loads(tq.partial_marking_rules_json or q.partial_marking_rules_json or "{}")
        per_correct = float(partial_rules.get("per_correct_option", 1.0) or 1.0)
        partial = round(min(tq.max_marks - 0.5, len(sel_set) * per_correct), 4)
        if partial <= 0:
            partial = float(len(sel_set))
        return False, partial, 0.0, partial

    # Single-choice MCQ, assertion-reason, statement-based, match-following, passage/DI/LR MCQ
    if set(sub_keys) == exp_keys and len(exp_keys) > 0:
        return True, round(tq.max_marks, 4), 0.0, 0.0
    neg = round(tq.negative_marks, 4)
    return False, -neg, neg, 0.0


def start_or_resume_attempt(
    session: Session,
    *,
    paper_uid: str,
    user_id: int | None = None,
) -> dict[str, Any]:
    paper = session.scalar(select(TestPaper).where(TestPaper.public_uid == paper_uid))
    if paper is None:
        raise ValueError(f"Test paper '{paper_uid}' not found.")

    exam = session.get(StudioExamination, paper.examination_id)
    # Students retain ability to reattempt/view their OWN previously generated historical papers even after expiration
    is_own_saved_paper = user_id is not None and paper.user_id == user_id
    if not is_own_saved_paper:
        enforce_student_entitlement(
            session,
            user_id=user_id,
            examination_code=exam.code if exam else None,
            is_demo=paper.is_demo,
        )

    now = datetime.now(timezone.utc)
    attempt: TestAttempt | None = None
    if user_id is not None:
        attempt = session.scalar(
            select(TestAttempt)
            .where(
                TestAttempt.test_paper_id == paper.id,
                TestAttempt.user_id == user_id,
                TestAttempt.status == "in_progress",
            )
            .order_by(TestAttempt.id.desc())
        )

    if attempt is None:
        attempt = TestAttempt(
            test_paper_id=paper.id,
            user_id=user_id,
            status="in_progress",
            started_at=now,
            expires_at=now + timedelta(minutes=paper.duration_minutes),
            maximum_marks=paper.maximum_marks,
        )
        session.add(attempt)
        session.commit()
        session.refresh(attempt)

    return get_attempt_state(session, attempt.id, user_id=user_id)


def get_attempt_state(
    session: Session,
    attempt_id: int,
    *,
    user_id: int | None = None,
    registry: Any | None = None,
) -> dict[str, Any]:
    attempt = session.get(TestAttempt, attempt_id)
    if attempt is None:
        raise ValueError(f"Attempt #{attempt_id} not found.")
    if attempt.user_id is not None and user_id != attempt.user_id:
        raise PermissionError("You do not have permission to view another student's test attempt.")

    paper = session.get(TestPaper, attempt.test_paper_id)
    assert paper is not None

    now = datetime.now(timezone.utc)
    expires_at = _as_utc(attempt.expires_at)

    # Auto-submit if timer expired while attempt was still in_progress
    if attempt.status == "in_progress" and now >= expires_at:
        return submit_attempt(session, attempt.id, user_id=user_id, registry=registry, auto_submitted=True)

    if attempt.status == "submitted":
        return _build_submitted_review(session, attempt)

    paper_data = serialize_test_paper(session, paper.public_uid, include_answers=False)
    saved_rows = session.scalars(select(StudentAnswer).where(StudentAnswer.attempt_id == attempt.id)).all()
    saved_map = {
        row.test_question_id: {
            "submitted_answer": json.loads(row.submitted_answer_json) if row.submitted_answer_json else None,
            "is_marked_for_review": row.is_marked_for_review,
            "time_spent_seconds": row.time_spent_seconds,
        }
        for row in saved_rows
    }
    remaining_seconds = max(0, int((expires_at - now).total_seconds()))

    return {
        "attempt_id": attempt.id,
        "status": attempt.status,
        "started_at": _as_utc(attempt.started_at).isoformat(),
        "expires_at": expires_at.isoformat(),
        "remaining_seconds": remaining_seconds,
        "saved_answers": saved_map,
        "paper": paper_data,
    }


def autosave_attempt_answer(
    session: Session,
    attempt_id: int,
    *,
    user_id: int | None,
    test_question_id: int,
    submitted_answer: dict[str, Any] | None,
    is_marked_for_review: bool = False,
    time_spent_seconds: int = 0,
    registry: Any | None = None,
) -> dict[str, Any]:
    attempt = session.get(TestAttempt, attempt_id)
    if attempt is None:
        raise ValueError(f"Attempt #{attempt_id} not found.")
    if attempt.user_id is not None and user_id != attempt.user_id:
        raise PermissionError("Unauthorized autosave attempt.")

    now = datetime.now(timezone.utc)
    if attempt.status == "submitted":
        raise ValueError("Cannot modify answers after test submission.")
    if now >= _as_utc(attempt.expires_at):
        return submit_attempt(session, attempt.id, user_id=user_id, registry=registry, auto_submitted=True)

    tq = session.get(TestQuestion, test_question_id)
    if tq is None or tq.test_paper_id != attempt.test_paper_id:
        raise ValueError("Question slot does not belong to this attempt's paper.")

    ans = session.scalar(
        select(StudentAnswer).where(
            StudentAnswer.attempt_id == attempt.id,
            StudentAnswer.test_question_id == tq.id,
        )
    )
    ans_json = json.dumps(submitted_answer) if submitted_answer else None
    if ans is None:
        ans = StudentAnswer(
            attempt_id=attempt.id,
            test_question_id=tq.id,
            question_id=tq.question_id,
            submitted_answer_json=ans_json,
            is_marked_for_review=is_marked_for_review,
            time_spent_seconds=max(0, time_spent_seconds),
        )
        session.add(ans)
    else:
        ans.submitted_answer_json = ans_json
        ans.is_marked_for_review = is_marked_for_review
        ans.time_spent_seconds = max(0, time_spent_seconds)

    attempt.time_spent_seconds = max(attempt.time_spent_seconds, int((now - _as_utc(attempt.started_at)).total_seconds()))
    session.commit()
    return {
        "saved": True,
        "attempt_id": attempt.id,
        "test_question_id": tq.id,
        "is_marked_for_review": is_marked_for_review,
        "remaining_seconds": max(0, int((_as_utc(attempt.expires_at) - now).total_seconds())),
    }


def _infer_mastery_level(accuracy: float, attempts: int) -> str:
    if attempts == 0:
        return "unassessed"
    if accuracy >= 80.0 and attempts >= 3:
        return "strong"
    if accuracy >= 55.0:
        return "developing"
    return "weak"


def submit_attempt(
    session: Session,
    attempt_id: int,
    *,
    user_id: int | None = None,
    registry: Any | None = None,
    auto_submitted: bool = False,
) -> dict[str, Any]:
    attempt = session.get(TestAttempt, attempt_id)
    if attempt is None:
        raise ValueError(f"Attempt #{attempt_id} not found.")
    if attempt.user_id is not None and user_id != attempt.user_id:
        raise PermissionError("Unauthorized attempt submission.")
    if attempt.status == "submitted":
        return _build_submitted_review(session, attempt)

    paper = session.get(TestPaper, attempt.test_paper_id)
    assert paper is not None
    exam = session.get(StudioExamination, paper.examination_id)
    assert exam is not None

    tq_rows = session.scalars(
        select(TestQuestion)
        .where(TestQuestion.test_paper_id == paper.id)
        .order_by(TestQuestion.display_order.asc(), TestQuestion.question_number.asc())
    ).all()
    saved_by_tq = {
        row.test_question_id: row
        for row in session.scalars(select(StudentAnswer).where(StudentAnswer.attempt_id == attempt.id)).all()
    }

    now = datetime.now(timezone.utc)
    total_score = 0.0
    max_marks = 0.0
    correct_cnt = 0
    incorrect_cnt = 0
    unattempted_cnt = 0
    partial_total = 0.0
    negative_total = 0.0

    subj_stats: dict[int, dict[str, Any]] = defaultdict(
        lambda: {"subject_code": "", "subject_name": "", "score": 0.0, "max_marks": 0.0, "correct": 0, "incorrect": 0, "unattempted": 0}
    )
    chap_stats: dict[int, dict[str, Any]] = defaultdict(
        lambda: {"chapter_id": 0, "chapter_code": "", "chapter_name": "", "attempts": 0, "correct": 0, "incorrect": 0, "time_seconds": 0}
    )
    topic_stats: dict[int, dict[str, Any]] = defaultdict(
        lambda: {"topic_id": 0, "topic_name": "", "attempts": 0, "correct": 0, "incorrect": 0}
    )

    for tq in tq_rows:
        q = session.get(Question, tq.question_id)
        if q is None:
            continue
        subj = session.get(Subject, q.subject_id)
        chap = session.get(Chapter, q.chapter_id)
        top = session.get(Topic, q.topic_id) if q.topic_id else None

        sa = saved_by_tq.get(tq.id)
        submitted_payload = json.loads(sa.submitted_answer_json) if (sa and sa.submitted_answer_json) else None
        is_correct, marks, neg, partial = score_question_response(q, tq, submitted_payload)

        if sa is None:
            sa = StudentAnswer(
                attempt_id=attempt.id,
                test_question_id=tq.id,
                question_id=q.id,
                submitted_answer_json=None,
                is_marked_for_review=False,
                time_spent_seconds=0,
            )
            session.add(sa)

        sa.is_correct = is_correct
        sa.marks_awarded = marks
        sa.negative_deducted = neg
        sa.partial_awarded = partial

        max_marks += tq.max_marks
        total_score += marks
        partial_total += partial
        negative_total += neg

        s_entry = subj_stats[q.subject_id]
        s_entry["subject_code"] = subj.code if subj else ""
        s_entry["subject_name"] = subj.name if subj else ""
        s_entry["score"] += marks
        s_entry["max_marks"] += tq.max_marks

        c_entry = chap_stats[q.chapter_id]
        c_entry["chapter_id"] = q.chapter_id
        c_entry["chapter_code"] = chap.code if chap else ""
        c_entry["chapter_name"] = chap.name if chap else ""
        c_entry["time_seconds"] += sa.time_spent_seconds

        if top is not None:
            t_entry = topic_stats[top.id]
            t_entry["topic_id"] = top.id
            t_entry["topic_name"] = top.name
        else:
            t_entry = None

        if is_correct is None:
            unattempted_cnt += 1
            s_entry["unattempted"] += 1
        else:
            q.total_attempt_count += 1
            c_entry["attempts"] += 1
            if t_entry is not None:
                t_entry["attempts"] += 1

            if is_correct:
                correct_cnt += 1
                s_entry["correct"] += 1
                c_entry["correct"] += 1
                if t_entry is not None:
                    t_entry["correct"] += 1
                q.correct_attempt_count += 1
            else:
                incorrect_cnt += 1
                s_entry["incorrect"] += 1
                c_entry["incorrect"] += 1
                if t_entry is not None:
                    t_entry["incorrect"] += 1
                # Auto-capture incorrect answers into personal AI Mistake Notebook
                if attempt.user_id is not None:
                    mb = session.scalar(
                        select(MistakeNotebookEntry).where(
                            MistakeNotebookEntry.user_id == attempt.user_id,
                            MistakeNotebookEntry.question_id == q.id,
                        )
                    )
                    inferred_cat = "partial_concept" if partial > 0 else ("negative_marking_trap" if neg > 0 else "conceptual_gap")
                    if mb is None:
                        session.add(
                            MistakeNotebookEntry(
                                user_id=attempt.user_id,
                                question_id=q.id,
                                examination_id=paper.examination_id,
                                chapter_id=q.chapter_id,
                                last_attempt_id=attempt.id,
                                mistake_category=inferred_cat,
                                mistake_count=1,
                                mastered=False,
                                next_review_at=now + timedelta(days=1),
                                interval_days=1,
                                ease_factor=2.5,
                            )
                        )
                    else:
                        mb.last_attempt_id = attempt.id
                        mb.mistake_count += 1
                        mb.mastered = False
                        mb.interval_days = 1
                        mb.next_review_at = now + timedelta(days=1)

            q.empirical_difficulty = round(1.0 - (q.correct_attempt_count / max(1, q.total_attempt_count)), 4)

    attempted_cnt = correct_cnt + incorrect_cnt
    accuracy_pct = round((correct_cnt / attempted_cnt) * 100.0, 2) if attempted_cnt > 0 else 0.0
    attempt_rate_pct = round((attempted_cnt / max(1, len(tq_rows))) * 100.0, 2)
    elapsed_sec = max(attempt.time_spent_seconds, int((now - _as_utc(attempt.started_at)).total_seconds()))

    # Update persistent ChapterMastery for authenticated student
    chapter_breakdown = []
    weak_chapters = []
    for cid, c in chap_stats.items():
        acc = round((c["correct"] / c["attempts"]) * 100.0, 2) if c["attempts"] > 0 else 0.0
        c["accuracy_pct"] = acc
        chapter_breakdown.append(c)
        if c["attempts"] > 0 and acc < 60.0:
            weak_chapters.append({"chapter_code": c["chapter_code"], "chapter_name": c["chapter_name"], "accuracy_pct": acc})

        if attempt.user_id is not None and c["attempts"] > 0:
            cm = session.scalar(
                select(ChapterMastery).where(
                    ChapterMastery.user_id == attempt.user_id,
                    ChapterMastery.chapter_id == cid,
                )
            )
            if cm is None:
                cm = ChapterMastery(
                    user_id=attempt.user_id,
                    examination_id=paper.examination_id,
                    chapter_id=cid,
                    attempts_count=c["attempts"],
                    correct_count=c["correct"],
                    accuracy_pct=acc,
                    avg_time_seconds=round(c["time_seconds"] / max(1, c["attempts"]), 1),
                    mastery_level=_infer_mastery_level(acc, c["attempts"]),
                    last_practiced_at=now,
                )
                session.add(cm)
            else:
                cm.attempts_count += c["attempts"]
                cm.correct_count += c["correct"]
                total_acc = round((cm.correct_count / max(1, cm.attempts_count)) * 100.0, 2)
                cm.accuracy_pct = total_acc
                cm.mastery_level = _infer_mastery_level(total_acc, cm.attempts_count)
                cm.last_practiced_at = now

    topic_breakdown = []
    for t in topic_stats.values():
        t["accuracy_pct"] = round((t["correct"] / t["attempts"]) * 100.0, 2) if t["attempts"] > 0 else 0.0
        topic_breakdown.append(t)

    recommendations: list[str] = []
    if attempted_cnt < 3:
        recommendations.append(
            "Sample too small (fewer than 3 attempted questions) to infer reliable conceptual weaknesses; complete a 10+ question practice set first."
        )
    else:
        if weak_chapters:
            names = ", ".join(w["chapter_name"] for w in weak_chapters[:3])
            recommendations.append(f"Priority revision chapters (<60% observed accuracy): {names}.")
        if negative_total > 0 and negative_total >= max(2.0, abs(total_score) * 0.15):
            recommendations.append(
                f"Negative marking reduced your score by {round(negative_total, 2)} marks — review doubtful eliminations before guessing."
            )
        if not recommendations:
            recommendations.append(f"Strong accuracy ({accuracy_pct}%) across attempted questions; increase difficulty or try a timed full set.")

    # Conditional Rank Predictor integration ONLY when test matches validated official full_mock pattern
    predicted_rank_estimate: dict[str, Any] | None = None
    if paper.is_official_pattern_eligible and paper.test_type == "full_mock" and registry is not None:
        sub_scores_map = {s["subject_code"]: s["score"] for s in subj_stats.values() if s.get("subject_code")}
        predicted_rank_estimate = predict_indicative_rank_from_attempt(
            registry,
            exam_code=exam.code,
            total_score=total_score,
            subject_scores=sub_scores_map,
        )

    attempt.status = "submitted"
    attempt.submitted_at = now
    attempt.time_spent_seconds = elapsed_sec
    attempt.total_score = round(total_score, 2)
    attempt.maximum_marks = round(max_marks, 2)
    attempt.accuracy_pct = accuracy_pct
    attempt.attempt_rate_pct = attempt_rate_pct
    summary_payload = {
        "auto_submitted": auto_submitted,
        "correct_count": correct_cnt,
        "incorrect_count": incorrect_cnt,
        "unattempted_count": unattempted_cnt,
        "partial_marks": round(partial_total, 2),
        "negative_marking": round(negative_total, 2),
    }
    attempt.score_summary_json = json.dumps(summary_payload)

    analytics = TestAnalytics(
        attempt_id=attempt.id,
        user_id=attempt.user_id,
        examination_id=paper.examination_id,
        subject_breakdown_json=json.dumps(list(subj_stats.values())),
        chapter_breakdown_json=json.dumps(chapter_breakdown),
        topic_breakdown_json=json.dumps(topic_breakdown),
        ai_recommendations_json=json.dumps(recommendations),
        predicted_rank_estimate_json=json.dumps(predicted_rank_estimate) if predicted_rank_estimate else None,
    )
    session.add(analytics)
    if paper.is_demo:
        record_analytics_event(session, "demo_completed", examination_code=exam.code)
    session.commit()
    return _build_submitted_review(session, attempt)


def _build_submitted_review(session: Session, attempt: TestAttempt) -> dict[str, Any]:
    paper = session.get(TestPaper, attempt.test_paper_id)
    assert paper is not None
    analytics = session.scalar(select(TestAnalytics).where(TestAnalytics.attempt_id == attempt.id))
    paper_with_answers = serialize_test_paper(session, paper.public_uid, include_answers=True)

    saved_by_tq = {
        row.test_question_id: row
        for row in session.scalars(select(StudentAnswer).where(StudentAnswer.attempt_id == attempt.id)).all()
    }
    question_review = []
    for item in paper_with_answers["questions"]:
        sa = saved_by_tq.get(item["test_question_id"])
        question_review.append(
            {
                **item,
                "submitted_answer": json.loads(sa.submitted_answer_json) if (sa and sa.submitted_answer_json) else None,
                "is_correct": sa.is_correct if sa else None,
                "marks_awarded": sa.marks_awarded if sa else 0.0,
                "negative_deducted": sa.negative_deducted if sa else 0.0,
                "partial_awarded": sa.partial_awarded if sa else 0.0,
                "time_spent_seconds": sa.time_spent_seconds if sa else 0,
            }
        )

    summary = json.loads(attempt.score_summary_json or "{}")
    return {
        "attempt_id": attempt.id,
        "status": "submitted",
        "paper_uid": paper.public_uid,
        "paper_title": paper.title,
        "examination_code": paper_with_answers["examination_code"],
        "examination_name": paper_with_answers["examination_name"],
        "mode": paper.mode,
        "is_official_pattern_eligible": paper.is_official_pattern_eligible,
        "submitted_at": _as_utc(attempt.submitted_at).isoformat() if attempt.submitted_at else None,
        "time_spent_seconds": attempt.time_spent_seconds,
        "total_score": attempt.total_score,
        "maximum_marks": attempt.maximum_marks,
        "accuracy_pct": attempt.accuracy_pct,
        "attempt_rate_pct": attempt.attempt_rate_pct,
        **summary,
        "subject_breakdown": json.loads(analytics.subject_breakdown_json) if analytics else [],
        "chapter_breakdown": json.loads(analytics.chapter_breakdown_json) if analytics else [],
        "topic_breakdown": json.loads(analytics.topic_breakdown_json) if analytics else [],
        "recommendations": json.loads(analytics.ai_recommendations_json or "[]") if analytics else [],
        "predicted_rank_estimate": json.loads(analytics.predicted_rank_estimate_json)
        if (analytics and analytics.predicted_rank_estimate_json)
        else None,
        "questions": question_review,
    }


def list_mistake_notebook(
    session: Session,
    *,
    user_id: int,
    exam_code: str | None = None,
    chapter_code: str | None = None,
    due_only: bool = False,
) -> list[dict[str, Any]]:
    q = select(MistakeNotebookEntry).where(MistakeNotebookEntry.user_id == user_id).order_by(MistakeNotebookEntry.next_review_at.asc())
    if exam_code:
        exam = session.scalar(select(StudioExamination).where(StudioExamination.code == exam_code))
        if exam is None:
            return []
        q = q.where(MistakeNotebookEntry.examination_id == exam.id)
    if chapter_code:
        chap_ids = session.scalars(select(Chapter.id).where(Chapter.code == chapter_code)).all()
        if not chap_ids:
            return []
        q = q.where(MistakeNotebookEntry.chapter_id.in_(chap_ids))

    now = datetime.now(timezone.utc)
    if due_only:
        q = q.where(
            MistakeNotebookEntry.mastered.is_(False),
            MistakeNotebookEntry.next_review_at.is_(None) | (MistakeNotebookEntry.next_review_at <= now),
        )
    entries = session.scalars(q).all()
    questions = serialize_questions_map(session, [e.question_id for e in entries], include_answers=True)
    out: list[dict[str, Any]] = []
    for e in entries:
        q_data = questions[e.question_id]
        out.append(
            {
                "id": e.id,
                "question_id": e.question_id,
                "mistake_category": e.mistake_category,
                "student_corrected_tag": e.student_corrected_tag,
                "notes": e.notes,
                "mistake_count": e.mistake_count,
                "mastered": e.mastered,
                "interval_days": e.interval_days,
                "ease_factor": round(e.ease_factor, 2),
                "next_review_at": _as_utc(e.next_review_at).isoformat() if e.next_review_at else None,
                "question": q_data,
            }
        )
    return out


def update_mistake_entry(
    session: Session,
    *,
    user_id: int,
    entry_id: int,
    notes: str | None = None,
    student_corrected_tag: str | None = None,
    mastered: bool | None = None,
    sm2_quality: int | None = None,
) -> dict[str, Any]:
    """Update notes, student tag correction, mastered toggle, or advance SM-2 spaced repetition interval."""
    entry = session.get(MistakeNotebookEntry, entry_id)
    if entry is None or entry.user_id != user_id:
        raise ValueError("Mistake notebook entry not found.")

    now = datetime.now(timezone.utc)
    if notes is not None:
        entry.notes = notes.strip() or None
    if student_corrected_tag is not None:
        entry.student_corrected_tag = student_corrected_tag.strip()[:64] or None
    if mastered is not None:
        entry.mastered = mastered
    if sm2_quality is not None:
        q_score = max(0, min(5, sm2_quality))
        if q_score < 3:
            entry.interval_days = 1
            entry.mastered = False
        else:
            if entry.interval_days <= 1:
                entry.interval_days = 3
            elif entry.interval_days == 3:
                entry.interval_days = 7
            else:
                entry.interval_days = max(1, round(entry.interval_days * entry.ease_factor))
            entry.ease_factor = max(1.3, entry.ease_factor + (0.1 - (5 - q_score) * (0.08 + (5 - q_score) * 0.02)))
        entry.next_review_at = now + timedelta(days=entry.interval_days)

    session.commit()
    return {
        "id": entry.id,
        "mistake_category": entry.mistake_category,
        "student_corrected_tag": entry.student_corrected_tag,
        "notes": entry.notes,
        "mastered": entry.mastered,
        "interval_days": entry.interval_days,
        "ease_factor": round(entry.ease_factor, 2),
        "next_review_at": _as_utc(entry.next_review_at).isoformat() if entry.next_review_at else None,
    }


def toggle_question_bookmark(
    session: Session,
    *,
    user_id: int,
    question_id: int,
    notes: str | None = None,
) -> dict[str, Any]:
    existing = session.scalar(
        select(Bookmark).where(Bookmark.user_id == user_id, Bookmark.question_id == question_id)
    )
    if existing is not None:
        if notes is not None:
            existing.notes = notes.strip() or None
            session.commit()
            return {"bookmarked": True, "bookmark_id": existing.id, "notes": existing.notes}
        session.delete(existing)
        session.commit()
        return {"bookmarked": False}

    q = session.get(Question, question_id)
    if q is None:
        raise ValueError("Question not found.")
    bm = Bookmark(user_id=user_id, question_id=q.id, notes=notes.strip() if notes else None)
    session.add(bm)
    session.commit()
    session.refresh(bm)
    return {"bookmarked": True, "bookmark_id": bm.id, "notes": bm.notes}


def build_mistake_reattempt_paper(
    session: Session,
    *,
    user_id: int,
    exam_code: str,
    limit: int = 10,
) -> dict[str, Any]:
    """Assemble a targeted revision paper from the student's unmastered Mistake Notebook questions."""
    slot = reserve_daily_test_slot(session, user_id=user_id, examination_code=exam_code)
    try:
        exam = session.scalar(select(StudioExamination).where(StudioExamination.code == slot["examination_code"]))
        if exam is None:
            raise ValueError(f"Unknown examination '{exam_code}'.")

        entries = session.scalars(
            select(MistakeNotebookEntry)
            .where(
                MistakeNotebookEntry.user_id == user_id,
                MistakeNotebookEntry.examination_id == exam.id,
                MistakeNotebookEntry.mastered.is_(False),
            )
            .order_by(MistakeNotebookEntry.mistake_count.desc(), MistakeNotebookEntry.next_review_at.asc())
            .limit(limit)
        ).all()
        if not entries:
            raise ValueError("No unmastered mistake notebook questions found for this examination.")

        title = f"{exam.short_name} Mistake Notebook Revision Drill"
        bp = TestBlueprint(
            user_id=user_id,
            examination_id=exam.id,
            title=title,
            test_type="weak_chapter",
            mode="custom_practice",
            config_json=json.dumps({"from_mistakes": True, "count": len(entries)}),
        )
        session.add(bp)
        session.flush()

        max_marks = 0.0
        valid_qs: list[Question] = []
        for e in entries:
            q = session.get(Question, e.question_id)
            if q and q.is_active:
                valid_qs.append(q)
                max_marks += q.max_marks

        paper = TestPaper(
            public_uid=f"mrev_{uuid.uuid4().hex[:10]}",
            blueprint_id=bp.id,
            user_id=user_id,
            examination_id=exam.id,
            title=title,
            mode="custom_practice",
            test_type="weak_chapter",
            is_demo=False,
            is_official_pattern_eligible=False,
            total_questions=len(valid_qs),
            maximum_marks=round(max_marks, 2),
            duration_minutes=max(10, len(valid_qs) * 2),
            language="en",
            status="ready",
        )
        session.add(paper)
        session.flush()

        for idx, q in enumerate(valid_qs, start=1):
            subj = session.get(Subject, q.subject_id)
            session.add(
                TestQuestion(
                    test_paper_id=paper.id,
                    question_id=q.id,
                    section_name=subj.name if subj else "Revision",
                    question_number=idx,
                    max_marks=q.max_marks,
                    negative_marks=q.negative_marks,
                    partial_marking_rules_json=q.partial_marking_rules_json,
                    display_order=idx,
                )
            )
        session.commit()
        daily_usage = finalize_daily_test_slot(
            session,
            user_id=user_id,
            examination_id=slot["examination_id"],
            ist_date=slot["ist_date"],
        )
        out = serialize_test_paper(session, paper.public_uid, include_answers=False)
        out["daily_usage"] = daily_usage
        return out
    except Exception:
        release_daily_test_slot(
            session,
            user_id=user_id,
            examination_id=slot["examination_id"],
            ist_date=slot["ist_date"],
        )
        raise
