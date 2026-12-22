"""Phase 7 Student Dashboard, Rank/College Predictor Integration, and Admin Business/Operations Metrics APIs."""

from __future__ import annotations

import json
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from backend.app.auth import require_admin
from backend.app.test_studio.ai_generator import get_ai_spend_summary
from backend.app.test_studio.auth_student import require_student
from backend.app.test_studio.database import get_db_session
from backend.app.test_studio.mock_engine import predict_indicative_rank_from_attempt
from backend.app.test_studio.models import (
    AIUsageLog,
    AnalyticsEvent,
    AuditLog,
    Bookmark,
    Chapter,
    ChapterMastery,
    DailyTestAllowance,
    ExaminationPattern,
    MistakeNotebookEntry,
    Payment,
    Question,
    QuestionReport,
    StudioExamination,
    StudentProfile,
    Subject,
    Subscription,
    TestAnalytics,
    TestAttempt,
    TestPaper,
    TestQuestion,
    User,
)
from backend.app.test_studio.subscriptions import (
    DEFAULT_DAILY_TEST_LIMIT,
    PLAN_AMOUNT_INR,
    ensure_usage_allowance_for_period,
    get_active_subscription,
    get_daily_usage_status,
    get_fair_usage_config,
    get_ist_date_and_next_reset,
    update_fair_usage_config,
)

student_router = APIRouter(prefix="/api/test-studio/student", tags=["test-studio-student-dashboard"])
admin_router = APIRouter(
    prefix="/api/admin/test-studio",
    tags=["admin-test-studio-dashboard"],
    dependencies=[Depends(require_admin)],
)


class ProfileUpdatePayload(BaseModel):
    display_name: str | None = Field(None, max_length=120)
    preferred_exam_code: str | None = Field(None, max_length=48)
    target_rank: int | None = Field(None, ge=1, le=5000000)
    target_college_id: int | None = Field(None, ge=1)
    preferred_language: Literal["en", "hi"] | None = None


class FairUsageConfigPayload(BaseModel):
    fresh_ai_questions_limit: int = Field(..., ge=10, le=2000)
    regenerations_limit: int = Field(..., ge=1, le=500)
    explanations_limit: int = Field(..., ge=5, le=2000)
    bank_practice_limit: int = Field(..., ge=50, le=50000)
    max_concurrent_jobs_per_user: int = Field(2, ge=1, le=10)
    daily_test_limit: int = Field(DEFAULT_DAILY_TEST_LIMIT, ge=1, le=50)


class AdminExamSubscriptionConfigPayload(BaseModel):
    is_active: bool = True
    daily_test_limit: int = Field(DEFAULT_DAILY_TEST_LIMIT, ge=1, le=50)


class QuestionLicensePayload(BaseModel):
    licensing_status: Literal["original_ai", "original_authored", "licensed", "authorized_import"]
    source_reference: str | None = Field(None, max_length=500)
    is_active: bool = True


@student_router.get("/dashboard")
def get_student_dashboard(
    request: Request,
    student: dict[str, Any] = Depends(require_student),
) -> dict[str, Any]:
    uid = student["id"]
    now = datetime.now(timezone.utc)
    with get_db_session() as session:
        profile = session.get(StudentProfile, uid)
        active_sub = get_active_subscription(session, uid)
        allowance = (
            ensure_usage_allowance_for_period(
                session,
                uid,
                period_start=active_sub.current_period_start,
                period_end=active_sub.current_period_end,
            )
            if active_sub is not None
            else None
        )

        papers = session.scalars(
            select(TestPaper)
            .where(TestPaper.user_id == uid)
            .order_by(TestPaper.created_at.desc(), TestPaper.id.desc())
            .limit(25)
        ).all()

        mastery_rows = session.execute(
            select(ChapterMastery, Chapter.code, Chapter.name, Subject.name)
            .outerjoin(Chapter, Chapter.id == ChapterMastery.chapter_id)
            .outerjoin(Subject, Subject.id == Chapter.subject_id)
            .where(ChapterMastery.user_id == uid)
            .order_by(ChapterMastery.accuracy_pct.asc())
        ).all()

        exam_map = {
            e.id: e
            for e in session.scalars(select(StudioExamination)).all()
        }

        total_questions_solved = 0
        acc_list: list[float] = []
        score_pct_list: list[float] = []
        subj_totals: dict[str, dict[str, float]] = defaultdict(lambda: {"score": 0.0, "max": 0.0})

        recent_attempts_out: list[dict[str, Any]] = []
        # Stream narrow rows in the original order. TestAnalytics is unique
        # per attempt, so neither join can multiply a student's scores.
        attempts = session.execute(
            select(
                TestAttempt.id, TestAttempt.score_summary_json, TestAttempt.accuracy_pct,
                TestAttempt.total_score, TestAttempt.maximum_marks, TestAttempt.time_spent_seconds,
                TestAttempt.submitted_at, TestPaper.public_uid, TestPaper.title,
                TestPaper.examination_id, TestPaper.is_official_pattern_eligible,
                TestAnalytics.subject_breakdown_json,
            )
            .select_from(TestAttempt)
            .outerjoin(TestPaper, TestPaper.id == TestAttempt.test_paper_id)
            .outerjoin(TestAnalytics, TestAnalytics.attempt_id == TestAttempt.id)
            .where(TestAttempt.user_id == uid, TestAttempt.status == "submitted")
            .order_by(TestAttempt.submitted_at.desc(), TestAttempt.id.desc())
            .execution_options(yield_per=128)
        )
        attempt_count = 0
        practice_dates: set[str] = set()
        latest_official_attempt = None
        for a in attempts:
            attempt_count += 1
            if a.submitted_at is not None:
                submitted = a.submitted_at
                if not submitted.tzinfo:
                    submitted = submitted.replace(tzinfo=timezone.utc)
                practice_dates.add(get_ist_date_and_next_reset(submitted)[0])
            if latest_official_attempt is None and a.is_official_pattern_eligible:
                latest_official_attempt = a
            summary = json.loads(a.score_summary_json or "{}")
            solved = int(summary.get("correct_count", 0)) + int(summary.get("incorrect_count", 0))
            total_questions_solved += solved
            if a.accuracy_pct is not None:
                acc_list.append(a.accuracy_pct)
            if a.total_score is not None and a.maximum_marks and a.maximum_marks > 0:
                score_pct_list.append((a.total_score / a.maximum_marks) * 100.0)

            if a.subject_breakdown_json:
                for sb in json.loads(a.subject_breakdown_json):
                    sname = sb.get("subject_name") or sb.get("subject_code") or "General"
                    subj_totals[sname]["score"] += float(sb.get("score", 0.0))
                    subj_totals[sname]["max"] += float(sb.get("max_marks", 0.0))

            if len(recent_attempts_out) < 12:
                recent_attempts_out.append(
                    {
                        "attempt_id": a.id,
                        "paper_uid": a.public_uid or "",
                        "paper_title": a.title if a.public_uid is not None else "Practice Paper",
                        "examination_code": exam_map[a.examination_id].code if a.examination_id in exam_map else "",
                        "total_score": a.total_score,
                        "maximum_marks": a.maximum_marks,
                        "accuracy_pct": a.accuracy_pct,
                        "time_spent_seconds": a.time_spent_seconds,
                        "submitted_at": a.submitted_at.isoformat() if a.submitted_at else None,
                    }
                )

        # Subject performance ranking (real submitted attempts only)
        ranked_subjects = sorted(
            [
                {
                    "subject_name": name,
                    "score_pct": round((vals["score"] / vals["max"]) * 100.0, 1) if vals["max"] > 0 else 0.0,
                }
                for name, vals in subj_totals.items()
                if vals["max"] > 0
            ],
            key=lambda x: x["score_pct"],
            reverse=True,
        )
        strongest_subject = ranked_subjects[0]["subject_name"] if ranked_subjects else None
        weakest_subject = ranked_subjects[-1]["subject_name"] if len(ranked_subjects) > 1 else (
            ranked_subjects[0]["subject_name"] if ranked_subjects and ranked_subjects[0]["score_pct"] < 60 else None
        )

        chapter_mastery_out = []
        weak_chapters_out = []
        for cm, chapter_code, chapter_name, subject_name in mastery_rows:
            ex = exam_map.get(cm.examination_id)
            item = {
                "chapter_id": cm.chapter_id,
                "chapter_code": chapter_code or "",
                "chapter_name": chapter_name if chapter_name is not None else f"Chapter #{cm.chapter_id}",
                "subject_name": subject_name or "",
                "examination_code": ex.code if ex else "",
                "attempts_count": cm.attempts_count,
                "correct_count": cm.correct_count,
                "accuracy_pct": cm.accuracy_pct,
                "mastery_level": cm.mastery_level,
            }
            chapter_mastery_out.append(item)
            if cm.mastery_level == "weak" or cm.accuracy_pct < 60.0:
                weak_chapters_out.append(item)

        due_mistakes, total_mistakes, bookmarks_cnt = session.execute(
            select(
                func.count(MistakeNotebookEntry.id).filter(
                    MistakeNotebookEntry.mastered.is_(False),
                    MistakeNotebookEntry.next_review_at.is_(None) | (MistakeNotebookEntry.next_review_at <= now),
                ),
                func.count(MistakeNotebookEntry.id),
                select(func.count(Bookmark.id)).where(Bookmark.user_id == uid).scalar_subquery(),
            ).where(MistakeNotebookEntry.user_id == uid)
        ).one()

        recommended_next = None
        if weak_chapters_out:
            top_weak = weak_chapters_out[0]
            recommended_next = {
                "examination_code": top_weak["examination_code"] or (profile.preferred_exam_code if profile else "jee_main") or "jee_main",
                "chapter_code": top_weak["chapter_code"],
                "chapter_name": top_weak["chapter_name"],
                "reason": f"Observed accuracy {top_weak['accuracy_pct']}% across {top_weak['attempts_count']} questions.",
            }

        # Target Rank & Indicative Predictor Context (kept clearly separate from official results)
        predictor_bridge: dict[str, Any] | None = None
        registry = getattr(request.app.state, "registry", None)
        sub_exam = (
            session.get(StudioExamination, active_sub.examination_id)
            if (active_sub and active_sub.examination_id)
            else None
        )
        pending_exam = (
            session.get(StudioExamination, active_sub.pending_examination_id)
            if (active_sub and active_sub.pending_examination_id)
            else None
        )
        pref_exam = (sub_exam.code if sub_exam else None) or (profile.preferred_exam_code if profile else None) or "jee_main"

        daily_usage = None
        if active_sub is not None:
            eid_for_daily = active_sub.examination_id
            if eid_for_daily is None:
                pref_row = session.scalar(select(StudioExamination).where(StudioExamination.code == pref_exam))
                eid_for_daily = pref_row.id if pref_row else None
            if eid_for_daily is not None:
                daily_usage = get_daily_usage_status(session, user_id=uid, examination_id=eid_for_daily)

        if registry is not None and score_pct_list:
            if latest_official_attempt and latest_official_attempt.total_score is not None:
                bridge = predict_indicative_rank_from_attempt(
                    registry,
                    exam_code=pref_exam,
                    total_score=latest_official_attempt.total_score,
                )
                if bridge is not None:
                    predictor_bridge = {
                        "eligible": True,
                        **bridge,
                        "target_rank": profile.target_rank if profile else None,
                        "target_college_id": profile.target_college_id if profile else None,
                        "notice": bridge["disclaimer"],
                    }

        headline = f"Welcome to {sub_exam.short_name} AI Pro" if sub_exam else "Welcome to ExamRank Test Studio"

        # Compute authentic IST study streak from recorded submitted attempts (never fabricated)
        attempt_ist_dates = sorted(practice_dates, reverse=True)
        today_ist_str, _ = get_ist_date_and_next_reset(now)
        yesterday_ist_str, _ = get_ist_date_and_next_reset(now - timedelta(days=1))
        practiced_today_ist = today_ist_str in attempt_ist_dates
        current_streak_days = 0
        longest_streak_days = 0
        if attempt_ist_dates:
            date_objs = [datetime.strptime(d, "%Y-%m-%d").date() for d in attempt_ist_dates]
            run = 1
            best = 1
            for idx_d in range(1, len(date_objs)):
                if (date_objs[idx_d - 1] - date_objs[idx_d]).days == 1:
                    run += 1
                    best = max(best, run)
                else:
                    run = 1
            longest_streak_days = best
            if attempt_ist_dates[0] in {today_ist_str, yesterday_ist_str}:
                cur = 1
                for idx_d in range(1, len(date_objs)):
                    if (date_objs[idx_d - 1] - date_objs[idx_d]).days == 1:
                        cur += 1
                    else:
                        break
                current_streak_days = cur

        return {
            "headline": headline,
            "profile": {
                "display_name": profile.display_name if profile else None,
                "preferred_exam_code": pref_exam,
                "target_rank": profile.target_rank if profile else None,
                "target_college_id": profile.target_college_id if profile else None,
                "preferred_language": profile.preferred_language if profile else "en",
            },
            "overview": {
                "total_tests_attempted": attempt_count,
                "total_questions_solved": total_questions_solved,
                "average_accuracy_pct": round(sum(acc_list) / len(acc_list), 2) if acc_list else None,
                "average_score_pct": round(sum(score_pct_list) / len(score_pct_list), 2) if score_pct_list else None,
                "strongest_subject": strongest_subject,
                "weakest_subject": weakest_subject,
                "mistakes_due_count": int(due_mistakes),
                "total_mistakes_count": int(total_mistakes),
                "bookmarks_count": int(bookmarks_cnt),
                "current_streak_days": current_streak_days,
                "longest_streak_days": longest_streak_days,
                "practiced_today_ist": practiced_today_ist,
                "last_practice_ist_date": attempt_ist_dates[0] if attempt_ist_dates else None,
            },
            "subject_analytics": ranked_subjects,
            "recent_attempts": recent_attempts_out,
            "my_papers": [
                {
                    "public_uid": p.public_uid,
                    "title": p.title,
                    "examination_code": exam_map[p.examination_id].code if p.examination_id in exam_map else "",
                    "examination_name": exam_map[p.examination_id].short_name if p.examination_id in exam_map else "Practice Exam",
                    "mode": p.mode,
                    "test_type": p.test_type,
                    "total_questions": p.total_questions,
                    "maximum_marks": p.maximum_marks,
                    "duration_minutes": p.duration_minutes,
                    "created_at": p.created_at.isoformat() if p.created_at else None,
                }
                for p in papers
            ],
            "chapter_mastery": chapter_mastery_out,
            "weak_chapters": weak_chapters_out[:8],
            "recommended_next_test": recommended_next,
            "predictor_bridge": predictor_bridge,
            "subscription": {
                "active": active_sub is not None,
                "plan_name": active_sub.plan_name if active_sub else "ExamRank AI Pro",
                "amount_inr": PLAN_AMOUNT_INR,
                "status": active_sub.status if active_sub else "none",
                "is_legacy_all_exam": active_sub.is_legacy_all_exam if active_sub else False,
                "subscribed_examination": (
                    {
                        "id": sub_exam.id,
                        "code": sub_exam.code,
                        "name": sub_exam.name,
                        "short_name": sub_exam.short_name,
                        "daily_test_limit": sub_exam.daily_test_limit,
                    }
                    if sub_exam is not None
                    else None
                ),
                "pending_examination": (
                    {
                        "id": pending_exam.id,
                        "code": pending_exam.code,
                        "name": pending_exam.name,
                        "short_name": pending_exam.short_name,
                    }
                    if pending_exam is not None
                    else None
                ),
                "cancel_at_period_end": active_sub.cancel_at_period_end if active_sub else False,
                "current_period_end": active_sub.current_period_end.isoformat()
                if (active_sub and active_sub.current_period_end)
                else None,
                "next_billing_at": (
                    active_sub.next_billing_at.isoformat()
                    if (active_sub and active_sub.next_billing_at)
                    else (active_sub.current_period_end.isoformat() if (active_sub and active_sub.current_period_end) else None)
                ),
            },
            "daily_usage": daily_usage,
            "usage_allowance": (
                {
                    "fresh_ai_questions_remaining": max(
                        0,
                        allowance.fresh_ai_questions_limit
                        - allowance.fresh_ai_questions_used
                        - allowance.fresh_ai_questions_reserved,
                    ),
                    "fresh_ai_questions_limit": allowance.fresh_ai_questions_limit,
                    "regenerations_remaining": max(0, allowance.regenerations_limit - allowance.regenerations_used),
                    "bank_practice_remaining": max(0, allowance.bank_practice_limit - allowance.bank_practice_used),
                    "period_end": allowance.period_end.isoformat(),
                }
                if allowance is not None
                else None
            ),
        }


@student_router.patch("/profile")
def update_student_profile(
    payload: ProfileUpdatePayload,
    student: dict[str, Any] = Depends(require_student),
) -> dict[str, Any]:
    with get_db_session() as session:
        profile = session.get(StudentProfile, student["id"])
        if profile is None:
            profile = StudentProfile(user_id=student["id"])
            session.add(profile)
        if payload.display_name is not None:
            profile.display_name = payload.display_name.strip() or None
        if payload.preferred_exam_code is not None:
            profile.preferred_exam_code = payload.preferred_exam_code.strip()
        if payload.target_rank is not None:
            profile.target_rank = payload.target_rank
        if payload.target_college_id is not None:
            profile.target_college_id = payload.target_college_id
        if payload.preferred_language is not None:
            profile.preferred_language = payload.preferred_language
        session.commit()
        return {
            "display_name": profile.display_name,
            "preferred_exam_code": profile.preferred_exam_code,
            "target_rank": profile.target_rank,
            "target_college_id": profile.target_college_id,
            "preferred_language": profile.preferred_language,
        }


@admin_router.get("/overview")
def admin_test_studio_overview() -> dict[str, Any]:
    """Recorded metrics only — strictly zero fabricated MRR, subscriber counts, or synthetic AI margins."""
    now = datetime.now(timezone.utc)
    since_30d = now - timedelta(days=30)

    with get_db_session() as session:
        total_students = session.scalar(
            select(func.count(User.id)).where(User.role == "student", User.deleted_at.is_(None))
        ) or 0
        active_subs = session.scalar(
            select(func.count(Subscription.id)).where(Subscription.status == "active")
        ) or 0
        new_subs_30d = session.scalar(
            select(func.count(Subscription.id)).where(
                Subscription.status == "active",
                Subscription.created_at >= since_30d,
            )
        ) or 0
        cancelled_subs = session.scalar(
            select(func.count(Subscription.id)).where(Subscription.status == "cancelled")
        ) or 0
        total_paid_ever = session.scalar(
            select(func.count(Subscription.id)).where(Subscription.status.in_(["active", "cancelled", "expired"]))
        ) or 0

        mrr_inr = int(active_subs) * PLAN_AMOUNT_INR
        captured_revenue_30d = session.scalar(
            select(func.coalesce(func.sum(Payment.amount_inr), 0)).where(
                Payment.status == "captured",
                Payment.created_at >= since_30d,
            )
        ) or 0

        spend = get_ai_spend_summary(session)
        total_q = session.scalar(select(func.count(Question.id)).where(Question.is_active.is_(True))) or 0
        validated_q = session.scalar(
            select(func.count(Question.id)).where(Question.is_active.is_(True), Question.validation_status == "validated")
        ) or 0
        flagged_q = session.scalar(
            select(func.count(Question.id)).where(Question.is_active.is_(True), Question.validation_status == "flagged_review")
        ) or 0
        total_slot_uses = session.scalar(select(func.count(TestQuestion.id))) or 0
        total_ai_calls = session.scalar(select(func.count(AIUsageLog.id))) or 0
        success_ai_calls = session.scalar(
            select(func.count(AIUsageLog.id)).where(AIUsageLog.status == "success")
        ) or 0
        open_reports = session.scalar(
            select(func.count(QuestionReport.id)).where(QuestionReport.status == "open")
        ) or 0
        confirmed_reports = session.scalar(
            select(func.count(QuestionReport.id)).where(QuestionReport.status == "confirmed_defect")
        ) or 0

        ai_cost_30d = float(spend.get("last_30_days_inr", 0.0))
        cost_per_question = round(ai_cost_30d / total_q, 4) if total_q > 0 and ai_cost_30d > 0 else 0.0
        cost_per_subscriber = round(ai_cost_30d / active_subs, 2) if active_subs > 0 else None
        bank_reuse_rate = (
            round(max(0.0, 1.0 - (total_ai_calls / max(1, total_slot_uses))) * 100.0, 1)
            if total_slot_uses > 0
            else None
        )
        gen_success_rate = round((success_ai_calls / total_ai_calls) * 100.0, 1) if total_ai_calls > 0 else None
        report_error_rate = round((confirmed_reports / total_q) * 100.0, 2) if total_q > 0 else None

        recent_payments = session.scalars(
            select(Payment).order_by(Payment.created_at.desc(), Payment.id.desc()).limit(20)
        ).all()
        recent_audits = session.scalars(
            select(AuditLog).order_by(AuditLog.created_at.desc(), AuditLog.id.desc()).limit(25)
        ).all()
        recent_users = session.scalars(
            select(User).where(User.deleted_at.is_(None)).order_by(User.id.desc()).limit(25)
        ).all()
        patterns = session.scalars(
            select(ExaminationPattern).order_by(ExaminationPattern.exam_year.desc(), ExaminationPattern.id.desc())
        ).all()

        # Per-examination recorded revenue, subscriber count, daily tests generated & AI costs
        today_ist, _ = get_ist_date_and_next_reset(now)
        all_exams = session.scalars(select(StudioExamination).order_by(StudioExamination.id.asc())).all()
        payment_failures_30d = session.scalar(
            select(func.count(Payment.id)).where(Payment.status == "failed", Payment.created_at >= since_30d)
        ) or 0
        scheduled_switches = session.scalar(
            select(func.count(Subscription.id)).where(
                Subscription.status.in_(["active", "cancelled"]),
                Subscription.pending_examination_id.is_not(None),
            )
        ) or 0

        exam_metrics = []
        total_tests_today = 0
        for ex in all_exams:
            ex_active_subs = session.scalar(
                select(func.count(Subscription.id)).where(
                    Subscription.examination_id == ex.id,
                    Subscription.status == "active",
                )
            ) or 0
            ex_tests_today = session.scalar(
                select(func.coalesce(func.sum(DailyTestAllowance.completed_tests), 0)).where(
                    DailyTestAllowance.examination_id == ex.id,
                    DailyTestAllowance.ist_date == today_ist,
                )
            ) or 0
            ex_total_papers = session.scalar(
                select(func.count(TestPaper.id)).where(
                    TestPaper.examination_id == ex.id,
                    TestPaper.is_demo.is_(False),
                )
            ) or 0
            ex_pending_switches = session.scalar(
                select(func.count(Subscription.id)).where(
                    Subscription.pending_examination_id == ex.id,
                    Subscription.status.in_(["active", "cancelled"]),
                )
            ) or 0
            ex_q_ids = select(Question.id).where(Question.examination_id == ex.id)
            ex_q_count = session.scalar(select(func.count()).select_from(ex_q_ids.subquery())) or 0
            total_tests_today += int(ex_tests_today)

            exam_metrics.append(
                {
                    "examination_code": ex.code,
                    "examination_name": ex.name,
                    "short_name": ex.short_name,
                    "is_active": ex.is_active,
                    "daily_test_limit": ex.daily_test_limit,
                    "active_subscribers": int(ex_active_subs),
                    "monthly_revenue_inr": int(ex_active_subs) * PLAN_AMOUNT_INR,
                    "tests_generated_today_ist": int(ex_tests_today),
                    "total_papers_generated": int(ex_total_papers),
                    "avg_tests_per_subscriber": (
                        round(float(ex_total_papers) / float(ex_active_subs), 2) if ex_active_subs > 0 else None
                    ),
                    "pending_switches_to_exam": int(ex_pending_switches),
                    "active_questions_count": int(ex_q_count),
                }
            )

        funnel_rows = session.execute(
            select(AnalyticsEvent.event_name, func.count(AnalyticsEvent.id)).group_by(AnalyticsEvent.event_name)
        ).all()
        funnel_metrics = {str(name): int(cnt) for name, cnt in funnel_rows}

        return {
            "business_metrics": {
                "data_origin": "recorded_database_metrics",
                "total_registered_students": int(total_students),
                "active_paid_subscribers": int(active_subs),
                "monthly_recurring_revenue_inr": mrr_inr,
                "captured_revenue_30d_inr": int(captured_revenue_30d),
                "new_subscriptions_30d": int(new_subs_30d),
                "cancelled_subscriptions": int(cancelled_subs),
                "payment_failures_30d": int(payment_failures_30d),
                "scheduled_switches_count": int(scheduled_switches),
                "total_tests_generated_today_ist": total_tests_today,
                "today_ist_date": today_ist,
                "retention_rate_pct": (
                    round(((total_paid_ever - cancelled_subs) / total_paid_ever) * 100.0, 1)
                    if total_paid_ever > 0
                    else None
                ),
                "ai_spend_today_inr": spend.get("today_inr", 0.0),
                "ai_spend_30d_inr": ai_cost_30d,
                "ai_cost_per_question_inr": cost_per_question,
                "ai_cost_per_subscriber_inr": cost_per_subscriber,
                "question_bank_reuse_rate_pct": bank_reuse_rate,
                "generation_success_rate_pct": gen_success_rate,
                "reported_error_rate_pct": report_error_rate,
                "estimated_contribution_margin_inr": round(float(captured_revenue_30d) - ai_cost_30d, 2),
            },
            "exam_metrics": exam_metrics,
            "funnel_metrics": funnel_metrics,
            "question_bank_stats": {
                "total_active": int(total_q),
                "validated": int(validated_q),
                "flagged_review": int(flagged_q),
                "open_reports": int(open_reports),
            },
            "fair_usage_config": get_fair_usage_config(),
            "recent_payments": [
                {
                    "id": p.id,
                    "user_id": p.user_id,
                    "amount_inr": p.amount_inr,
                    "status": p.status,
                    "razorpay_payment_id": p.razorpay_payment_id,
                    "created_at": p.created_at.isoformat() if p.created_at else None,
                }
                for p in recent_payments
            ],
            "users": [
                {
                    "id": u.id,
                    "email": u.email,
                    "role": u.role,
                    "auth_provider": u.auth_provider,
                    "is_active": u.is_active,
                    "created_at": u.created_at.isoformat() if u.created_at else None,
                }
                for u in recent_users
            ],
            "patterns_summary": [
                {
                    "id": pat.id,
                    "examination_id": pat.examination_id,
                    "exam_year": pat.exam_year,
                    "config_version": pat.config_version,
                    "verification_status": pat.verification_status,
                }
                for pat in patterns
            ],
            "audit_logs": [
                {
                    "id": a.id,
                    "actor_role": a.actor_role,
                    "action": a.action,
                    "resource_type": a.resource_type,
                    "resource_id": a.resource_id,
                    "created_at": a.created_at.isoformat() if a.created_at else None,
                }
                for a in recent_audits
            ],
        }


@admin_router.patch("/fair-usage")
def admin_update_fair_usage(payload: FairUsageConfigPayload) -> dict[str, int]:
    return update_fair_usage_config(payload.model_dump())


@admin_router.patch("/examinations/{exam_code}")
def admin_update_examination_subscription_settings(
    exam_code: str,
    payload: AdminExamSubscriptionConfigPayload,
) -> dict[str, Any]:
    with get_db_session() as session:
        exam = session.scalar(select(StudioExamination).where(StudioExamination.code == exam_code.strip().lower()))
        if exam is None:
            raise HTTPException(status_code=404, detail=f"Examination '{exam_code}' not found.")
        exam.is_active = payload.is_active
        exam.daily_test_limit = payload.daily_test_limit
        session.add(
            AuditLog(
                actor_role="admin",
                action="update_exam_subscription_settings",
                resource_type="examination",
                resource_id=exam.code,
                metadata_json=json.dumps(
                    {"is_active": exam.is_active, "daily_test_limit": exam.daily_test_limit}
                ),
            )
        )
        session.commit()
        return {
            "examination_code": exam.code,
            "is_active": exam.is_active,
            "daily_test_limit": exam.daily_test_limit,
        }


@admin_router.patch("/questions/{question_id:int}/license")
def admin_update_question_license(
    question_id: int,
    payload: QuestionLicensePayload,
) -> dict[str, Any]:
    with get_db_session() as session:
        q = session.get(Question, question_id)
        if q is None:
            raise HTTPException(status_code=404, detail="Question not found.")
        q.licensing_status = payload.licensing_status
        q.source_reference = payload.source_reference.strip() if payload.source_reference else None
        q.is_active = payload.is_active
        session.add(
            AuditLog(
                actor_role="admin",
                action="update_question_license",
                resource_type="question",
                resource_id=q.public_uid,
                metadata_json=json.dumps({"licensing_status": q.licensing_status, "is_active": q.is_active}),
            )
        )
        session.commit()
        return {"id": q.id, "licensing_status": q.licensing_status, "is_active": q.is_active}


@admin_router.post("/users/{user_id:int}/toggle-active")
def admin_toggle_user_active(user_id: int, active: bool = Query(...)) -> dict[str, Any]:
    with get_db_session() as session:
        user = session.get(User, user_id)
        if user is None:
            raise HTTPException(status_code=404, detail="User not found.")
        user.is_active = active
        session.add(
            AuditLog(
                actor_role="admin",
                action="toggle_user_active",
                resource_type="user",
                resource_id=str(user.id),
                metadata_json=json.dumps({"is_active": active}),
            )
        )
        session.commit()
        return {"user_id": user.id, "is_active": user.is_active}
