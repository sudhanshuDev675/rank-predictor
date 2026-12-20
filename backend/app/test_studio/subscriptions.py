"""Examination-Specific Single Subscription (₹49/mo per Exam), 5 Tests/Day IST Allowance, Razorpay & Exam Switching."""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.app.test_studio.models import (
    AnalyticsEvent,
    AuditLog,
    DailyTestAllowance,
    Payment,
    StudioExamination,
    Subscription,
    UsageAllowance,
    User,
)

PLAN_CODE = "examrank_ai_pro"
PLAN_NAME = "ExamRank AI Pro"
PLAN_AMOUNT_INR = 49
PLAN_AMOUNT_PAISE = 4900
PLAN_CURRENCY = "INR"
BILLING_CYCLE = "monthly"
DAILY_MOCK_TEST_LIMIT = 5
DEFAULT_DAILY_TEST_LIMIT = DAILY_MOCK_TEST_LIMIT

# Administrator-configurable internal AI/regeneration fair-usage guardrails per subscriber/month
DEFAULT_FAIR_USAGE_CONFIG: dict[str, int] = {
    "fresh_ai_questions_limit": 120,
    "regenerations_limit": 20,
    "explanations_limit": 80,
    "bank_practice_limit": 2500,
    "max_concurrent_jobs_per_user": 2,
    "daily_test_limit": DEFAULT_DAILY_TEST_LIMIT,
}

_RUNTIME_FAIR_USAGE_CONFIG = dict(DEFAULT_FAIR_USAGE_CONFIG)


def get_fair_usage_config() -> dict[str, int]:
    return dict(_RUNTIME_FAIR_USAGE_CONFIG)


def update_fair_usage_config(updates: dict[str, int]) -> dict[str, int]:
    for key in DEFAULT_FAIR_USAGE_CONFIG:
        if key in updates and isinstance(updates[key], int) and updates[key] > 0:
            _RUNTIME_FAIR_USAGE_CONFIG[key] = updates[key]
    return dict(_RUNTIME_FAIR_USAGE_CONFIG)


def get_ist_timezone() -> timezone | ZoneInfo:
    try:
        return ZoneInfo("Asia/Kolkata")
    except ZoneInfoNotFoundError:
        return timezone(timedelta(hours=5, minutes=30))


def get_ist_date_and_next_reset(now: datetime | None = None) -> tuple[str, datetime]:
    """Return (YYYY-MM-DD in Asia/Kolkata, UTC datetime of next midnight IST)."""
    ist = get_ist_timezone()
    ref_utc = _as_utc(now) if now is not None else datetime.now(timezone.utc)
    assert ref_utc is not None
    local_ist = ref_utc.astimezone(ist)
    ist_date = local_ist.strftime("%Y-%m-%d")
    next_midnight_ist = (local_ist + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return ist_date, next_midnight_ist.astimezone(timezone.utc)


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


class EntitlementError(Exception):
    def __init__(
        self,
        message: str,
        *,
        status_code: int = 403,
        error_code: str = "SUBSCRIPTION_REQUIRED",
        extra: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.error_code = error_code
        self.extra = extra or {}


class UsageAllowanceExceededError(Exception):
    def __init__(
        self,
        message: str,
        *,
        error_code: str = "DAILY_TEST_LIMIT_REACHED",
        extra: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.error_code = error_code
        self.extra = extra or {}


def resolve_canonical_examination(session: Session, examination_code: str) -> StudioExamination:
    clean = (examination_code or "").strip().lower()
    exam = session.scalar(select(StudioExamination).where(StudioExamination.code == clean))
    if exam is None or not exam.is_active:
        raise EntitlementError(
            f"Examination '{examination_code}' is unavailable or inactive.",
            status_code=404 if exam is None else 422,
            error_code="EXAM_UNAVAILABLE",
        )
    return exam


def expire_elapsed_subscriptions(
    session: Session,
    user_id: int | None = None,
    *,
    now: datetime | None = None,
) -> int:
    """Transition elapsed active/cancelled/past_due subscriptions into 'expired' when period_end has passed."""
    ref_now = _as_utc(now) or datetime.now(timezone.utc)
    q = select(Subscription).where(Subscription.status.in_(["active", "cancelled", "past_due"]))
    if user_id is not None:
        q = q.where(Subscription.user_id == user_id)
    rows = session.scalars(q).all()
    changed = 0
    for sub in rows:
        end = _as_utc(sub.current_period_end)
        if end is not None and end <= ref_now:
            sub.status = "expired"
            changed += 1
    if changed:
        session.commit()
    return changed


def get_active_subscription(
    session: Session,
    user_id: int,
    *,
    now: datetime | None = None,
) -> Subscription | None:
    ref_now = _as_utc(now) or datetime.now(timezone.utc)
    expire_elapsed_subscriptions(session, user_id=user_id, now=ref_now)
    rows = session.scalars(
        select(Subscription)
        .where(
            Subscription.user_id == user_id,
            Subscription.status.in_(["active", "cancelled"]),
        )
        .order_by(Subscription.current_period_end.desc(), Subscription.id.desc())
    ).all()
    for sub in rows:
        end = _as_utc(sub.current_period_end)
        if sub.status == "active" and (end is None or end > ref_now):
            return sub
        if sub.status == "cancelled" and sub.cancel_at_period_end and end is not None and end > ref_now:
            return sub
    return None


def _has_expired_history(session: Session, user_id: int) -> bool:
    row = session.scalar(
        select(Subscription.id).where(
            Subscription.user_id == user_id,
            Subscription.status == "expired",
        )
    )
    return row is not None


def ensure_usage_allowance_for_period(
    session: Session,
    user_id: int,
    *,
    period_start: datetime | None = None,
    period_end: datetime | None = None,
) -> UsageAllowance:
    now = datetime.now(timezone.utc)
    start = _as_utc(period_start) or now
    end = _as_utc(period_end) or (start + timedelta(days=30))
    existing = session.scalar(
        select(UsageAllowance)
        .where(UsageAllowance.user_id == user_id, UsageAllowance.period_end >= now)
        .order_by(UsageAllowance.period_end.desc())
    )
    if existing is not None:
        return existing

    cfg = get_fair_usage_config()
    row = UsageAllowance(
        user_id=user_id,
        period_start=start,
        period_end=end,
        fresh_ai_questions_limit=cfg["fresh_ai_questions_limit"],
        regenerations_limit=cfg["regenerations_limit"],
        explanations_limit=cfg["explanations_limit"],
        bank_practice_limit=cfg["bank_practice_limit"],
    )
    session.add(row)
    session.commit()
    session.refresh(row)
    return row


def enforce_student_entitlement(
    session: Session,
    *,
    user_id: int | None,
    examination_code: str | None = None,
    is_demo: bool = False,
    now: datetime | None = None,
) -> Subscription | None:
    """Strict server-side exam-specific entitlement enforcement."""
    if is_demo:
        return None
    if user_id is None:
        raise EntitlementError(
            f"Sign in and subscribe to your chosen exam (₹49/month, {DEFAULT_DAILY_TEST_LIMIT} mock tests/day) or try the free 5-question demo.",
            status_code=401,
            error_code="SUBSCRIPTION_REQUIRED",
        )

    sub = get_active_subscription(session, user_id, now=now)
    if sub is None:
        if _has_expired_history(session, user_id):
            raise EntitlementError(
                "Your ExamRank AI Pro subscription has expired. Renew your exam or choose a new examination for ₹49/month.",
                status_code=403,
                error_code="SUBSCRIPTION_EXPIRED",
            )
        raise EntitlementError(
            f"An active ₹49/month examination subscription is required. Choose your examination to unlock up to {DEFAULT_DAILY_TEST_LIMIT} tests daily.",
            status_code=403,
            error_code="SUBSCRIPTION_REQUIRED",
        )

    if examination_code:
        req_exam = resolve_canonical_examination(session, examination_code)
        # Preserve legacy all-exam paid subscribers cleanly until their paid period ends
        if sub.is_legacy_all_exam and sub.examination_id is None:
            return sub
        if sub.examination_id != req_exam.id:
            sub_exam = session.get(StudioExamination, sub.examination_id) if sub.examination_id else None
            sub_exam_name = sub_exam.short_name if sub_exam else "another examination"
            sub_exam_code = sub_exam.code if sub_exam else ""
            raise EntitlementError(
                f"Your current subscription is for {sub_exam_name}. To access {req_exam.short_name}, schedule an examination change for your next billing period.",
                status_code=403,
                error_code="EXAM_NOT_SUBSCRIBED",
                extra={
                    "subscribed_examination_code": sub_exam_code,
                    "subscribed_examination_name": sub_exam_name,
                    "requested_examination_code": req_exam.code,
                },
            )
    return sub


# ---------------------------------------------------------------------------
# Daily 5-Test Allowance (IST Midnight Reset, Atomic Slot Reservation)
# ---------------------------------------------------------------------------

def get_daily_usage_status(
    session: Session,
    *,
    user_id: int,
    examination_id: int,
    now: datetime | None = None,
) -> dict[str, Any]:
    ist_date, next_reset = get_ist_date_and_next_reset(now)
    exam = session.get(StudioExamination, examination_id)
    limit = int(exam.daily_test_limit if exam else get_fair_usage_config().get("daily_test_limit", DEFAULT_DAILY_TEST_LIMIT))
    row = session.scalar(
        select(DailyTestAllowance).where(
            DailyTestAllowance.user_id == user_id,
            DailyTestAllowance.examination_id == examination_id,
            DailyTestAllowance.ist_date == ist_date,
        )
    )
    completed = int(row.completed_tests) if row else 0
    reserved = int(row.reserved_tests) if row else 0
    used_total = completed + reserved
    return {
        "ist_date": ist_date,
        "daily_limit": limit,
        "completed_tests": completed,
        "reserved_tests": reserved,
        "remaining_tests": max(0, limit - used_total),
        "resets_at_ist": next_reset.isoformat(),
        "reset_label": "Resets at midnight IST (Asia/Kolkata)",
    }


def _ensure_daily_allowance_row(
    session: Session,
    *,
    user_id: int,
    examination_id: int,
    ist_date: str,
    daily_limit: int,
) -> DailyTestAllowance:
    row = session.scalar(
        select(DailyTestAllowance).where(
            DailyTestAllowance.user_id == user_id,
            DailyTestAllowance.examination_id == examination_id,
            DailyTestAllowance.ist_date == ist_date,
        )
    )
    if row is not None:
        if row.daily_limit != daily_limit:
            row.daily_limit = daily_limit
            session.flush()
        return row
    try:
        row = DailyTestAllowance(
            user_id=user_id,
            examination_id=examination_id,
            ist_date=ist_date,
            daily_limit=daily_limit,
            completed_tests=0,
            reserved_tests=0,
        )
        session.add(row)
        session.flush()
        return row
    except IntegrityError:
        session.rollback()
        existing = session.scalar(
            select(DailyTestAllowance).where(
                DailyTestAllowance.user_id == user_id,
                DailyTestAllowance.examination_id == examination_id,
                DailyTestAllowance.ist_date == ist_date,
            )
        )
        assert existing is not None
        return existing


def reserve_daily_test_slot(
    session: Session,
    *,
    user_id: int,
    examination_code: str,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Atomically reserve 1 daily test slot for the current IST date, guarding against concurrency races."""
    sub = enforce_student_entitlement(
        session,
        user_id=user_id,
        examination_code=examination_code,
        is_demo=False,
        now=now,
    )
    assert sub is not None
    exam = resolve_canonical_examination(session, examination_code)
    ist_date, next_reset = get_ist_date_and_next_reset(now)
    limit = int(exam.daily_test_limit or DEFAULT_DAILY_TEST_LIMIT)

    _ensure_daily_allowance_row(
        session,
        user_id=user_id,
        examination_id=exam.id,
        ist_date=ist_date,
        daily_limit=limit,
    )
    session.commit()

    ref_utc = _as_utc(now) or datetime.now(timezone.utc)
    res = session.execute(
        text(
            "UPDATE ts_daily_test_allowances "
            "SET reserved_tests = reserved_tests + 1, updated_at = :ts "
            "WHERE user_id = :uid AND examination_id = :eid AND ist_date = :d "
            "AND (completed_tests + reserved_tests) < daily_limit"
        ),
        {"ts": ref_utc, "uid": user_id, "eid": exam.id, "d": ist_date},
    )
    session.commit()

    if res.rowcount != 1:
        status = get_daily_usage_status(session, user_id=user_id, examination_id=exam.id, now=now)
        raise UsageAllowanceExceededError(
            f"{status['completed_tests']}/{status['daily_limit']} tests generated today — daily limit reached for {exam.short_name}. Allowance resets at midnight IST.",
            error_code="DAILY_TEST_LIMIT_REACHED",
            extra=status,
        )

    return {
        "examination_id": exam.id,
        "examination_code": exam.code,
        "ist_date": ist_date,
        "resets_at_ist": next_reset.isoformat(),
    }


def finalize_daily_test_slot(
    session: Session,
    *,
    user_id: int,
    examination_id: int,
    ist_date: str,
) -> dict[str, Any]:
    session.execute(
        text(
            "UPDATE ts_daily_test_allowances "
            "SET reserved_tests = CASE WHEN reserved_tests > 0 THEN reserved_tests - 1 ELSE 0 END, "
            "completed_tests = completed_tests + 1, updated_at = :ts "
            "WHERE user_id = :uid AND examination_id = :eid AND ist_date = :d"
        ),
        {"ts": datetime.now(timezone.utc), "uid": user_id, "eid": examination_id, "d": ist_date},
    )
    session.commit()
    return get_daily_usage_status(session, user_id=user_id, examination_id=examination_id)


def release_daily_test_slot(
    session: Session,
    *,
    user_id: int,
    examination_id: int,
    ist_date: str,
) -> None:
    session.execute(
        text(
            "UPDATE ts_daily_test_allowances "
            "SET reserved_tests = CASE WHEN reserved_tests > 0 THEN reserved_tests - 1 ELSE 0 END, "
            "updated_at = :ts "
            "WHERE user_id = :uid AND examination_id = :eid AND ist_date = :d"
        ),
        {"ts": datetime.now(timezone.utc), "uid": user_id, "eid": examination_id, "d": ist_date},
    )
    session.commit()


# ---------------------------------------------------------------------------
# Internal Fair Usage AI / Question-Regeneration Guardrails
# ---------------------------------------------------------------------------

AllowanceKind = Literal["fresh_ai_questions", "regenerations", "explanations", "bank_practice"]


def reserve_usage_allowance(
    session: Session,
    user_id: int,
    kind: AllowanceKind,
    units: int = 1,
) -> UsageAllowance:
    """Reserve internal AI / regeneration guardrails; daily test caps live separately in ts_daily_test_allowances."""
    if units <= 0:
        return ensure_usage_allowance_for_period(session, user_id)
    sub = get_active_subscription(session, user_id)
    if sub is None:
        raise EntitlementError("Active ₹49/month examination subscription required.", status_code=403)

    row = ensure_usage_allowance_for_period(
        session,
        user_id,
        period_start=sub.current_period_start,
        period_end=sub.current_period_end,
    )

    if kind == "fresh_ai_questions":
        available = row.fresh_ai_questions_limit - (row.fresh_ai_questions_used + row.fresh_ai_questions_reserved)
        if available < units:
            raise UsageAllowanceExceededError(
                f"Monthly fresh AI generation budget reached ({row.fresh_ai_questions_used}/{row.fresh_ai_questions_limit}). Existing verified question-bank practice remains available within daily limits.",
                error_code="GENERATION_BUDGET_EXCEEDED",
            )
        row.fresh_ai_questions_reserved += units
    elif kind == "regenerations":
        if row.regenerations_limit - row.regenerations_used < units:
            raise UsageAllowanceExceededError(
                "Monthly question regeneration allowance reached.",
                error_code="GENERATION_BUDGET_EXCEEDED",
            )
        row.regenerations_used += units
    elif kind == "explanations":
        if row.explanations_limit - row.explanations_used < units:
            raise UsageAllowanceExceededError(
                "Monthly AI explanation allowance reached.",
                error_code="GENERATION_BUDGET_EXCEEDED",
            )
        row.explanations_used += units
    elif kind == "bank_practice":
        if row.bank_practice_limit - row.bank_practice_used < units:
            raise UsageAllowanceExceededError(
                "Monthly fair-usage question-bank cap reached.",
                error_code="GENERATION_BUDGET_EXCEEDED",
            )
        row.bank_practice_used += units

    session.commit()
    session.refresh(row)
    return row


def finalize_fresh_ai_reservation(
    session: Session,
    user_id: int,
    *,
    reserved_units: int,
    succeeded_units: int,
) -> UsageAllowance:
    row = ensure_usage_allowance_for_period(session, user_id)
    actual_reserved = min(reserved_units, row.fresh_ai_questions_reserved)
    row.fresh_ai_questions_reserved = max(0, row.fresh_ai_questions_reserved - actual_reserved)
    billable = max(0, min(succeeded_units, reserved_units))
    row.fresh_ai_questions_used += billable
    session.commit()
    session.refresh(row)
    return row


def release_usage_allowance(
    session: Session,
    user_id: int,
    kind: AllowanceKind,
    units: int,
) -> UsageAllowance:
    row = ensure_usage_allowance_for_period(session, user_id)
    if kind == "fresh_ai_questions":
        row.fresh_ai_questions_reserved = max(0, row.fresh_ai_questions_reserved - units)
    elif kind == "regenerations":
        row.regenerations_used = max(0, row.regenerations_used - units)
    elif kind == "explanations":
        row.explanations_used = max(0, row.explanations_used - units)
    elif kind == "bank_practice":
        row.bank_practice_used = max(0, row.bank_practice_used - units)
    session.commit()
    session.refresh(row)
    return row


# ---------------------------------------------------------------------------
# Razorpay Checkout, Verification, Webhooks, Switching & Lifecycle
# ---------------------------------------------------------------------------

def _razorpay_credentials() -> tuple[str, str, str]:
    key_id = os.environ.get("RAZORPAY_KEY_ID", "").strip()
    key_secret = os.environ.get("RAZORPAY_KEY_SECRET", "").strip()
    webhook_secret = os.environ.get("RAZORPAY_WEBHOOK_SECRET", "").strip() or key_secret
    return key_id, key_secret, webhook_secret


def _get_razorpay_client() -> Any | None:
    key_id, key_secret, _ = _razorpay_credentials()
    if not key_id or not key_secret:
        return None
    import razorpay

    return razorpay.Client(auth=(key_id, key_secret))


ALLOWED_ANALYTICS_EVENTS = {
    "demo_started",
    "demo_completed",
    "checkout_initiated",
    "payment_verified",
    "subscription_renewed",
    "subscription_cancelled",
    "payment_failed",
    "daily_challenge_submitted",
}


def record_analytics_event(
    session: Session,
    event_name: str,
    *,
    examination_code: str | None = None,
    metadata: dict[str, Any] | None = None,
    now: datetime | None = None,
) -> None:
    """Record a strictly non-PII aggregate conversion/engagement event."""
    if event_name not in ALLOWED_ANALYTICS_EVENTS:
        return
    ist_date, _ = get_ist_date_and_next_reset(now)
    session.add(
        AnalyticsEvent(
            event_name=event_name,
            examination_code=examination_code,
            ist_date=ist_date,
            metadata_json=json.dumps(metadata or {}),
        )
    )


def create_single_plan_checkout(
    session: Session,
    user_id: int,
    *,
    examination_code: str,
    confirm_selected_exam: bool = True,
    plan_code: str = PLAN_CODE,
    billing_mode: Literal["subscription", "order"] = "order",
) -> dict[str, Any]:
    """Create a Razorpay order/subscription bound strictly to ONE canonical exam at ₹49/mo."""
    if plan_code != PLAN_CODE:
        raise ValueError(f"Only one subscription tier is supported: '{PLAN_CODE}' (₹49/month per exam).")
    if not confirm_selected_exam:
        raise ValueError("Explicit confirmation of the selected examination is required before checkout.")

    exam = resolve_canonical_examination(session, examination_code)

    existing_active = get_active_subscription(session, user_id)
    if existing_active is not None:
        cur_exam = session.get(StudioExamination, existing_active.examination_id) if existing_active.examination_id else None
        cur_name = cur_exam.short_name if cur_exam else ("All-Exam Legacy" if existing_active.is_legacy_all_exam else "another exam")
        raise EntitlementError(
            f"You already have an active subscription for {cur_name}. Only one active examination subscription is allowed at a time; schedule an examination change for your next billing cycle instead.",
            status_code=409,
            error_code="ACTIVE_SUBSCRIPTION_EXISTS",
            extra={"active_examination_code": cur_exam.code if cur_exam else None},
        )

    user = session.get(User, user_id)
    if user is None:
        raise ValueError("Student account not found.")

    key_id, _, _ = _razorpay_credentials()
    plan_id_env = os.environ.get("RAZORPAY_PLAN_ID_PRO_49", "").strip()

    sub = Subscription(
        user_id=user.id,
        examination_id=exam.id,
        pending_examination_id=None,
        plan_code=PLAN_CODE,
        plan_name=f"{exam.short_name} AI Pro",
        amount_inr=PLAN_AMOUNT_INR,
        currency=PLAN_CURRENCY,
        billing_cycle=BILLING_CYCLE,
        status="created",
        razorpay_plan_id=plan_id_env or None,
        is_legacy_all_exam=False,
    )
    session.add(sub)
    session.flush()

    order_id = f"order_{uuid.uuid4().hex[:14]}"
    rzp_sub_id: str | None = None
    client = _get_razorpay_client()
    mode_label = "test_stub"

    if client is not None and not key_id.startswith("rzp_test_stub"):
        mode_label = "live_razorpay" if key_id.startswith("rzp_live_") else "razorpay_test"
        notes = {
            "user_id": str(user.id),
            "plan_code": PLAN_CODE,
            "examination_id": str(exam.id),
            "examination_code": exam.code,
            "internal_subscription_id": str(sub.id),
        }
        if billing_mode == "subscription" and plan_id_env:
            remote_sub = client.subscription.create(
                {
                    "plan_id": plan_id_env,
                    "customer_notify": 1,
                    "total_count": 120,
                    "notes": notes,
                }
            )
            rzp_sub_id = str(remote_sub["id"])
            sub.razorpay_subscription_id = rzp_sub_id
        else:
            remote_order = client.order.create(
                {
                    "amount": PLAN_AMOUNT_PAISE,
                    "currency": PLAN_CURRENCY,
                    "receipt": f"er_{exam.code}_{user.id}_{sub.id}"[:40],
                    "notes": notes,
                }
            )
            order_id = str(remote_order["id"])

    payment = Payment(
        user_id=user.id,
        subscription_id=sub.id,
        razorpay_order_id=order_id if rzp_sub_id is None else None,
        amount_inr=PLAN_AMOUNT_INR,
        currency=PLAN_CURRENCY,
        status="created",
        payload_json=json.dumps(
            {
                "plan_code": PLAN_CODE,
                "examination_id": exam.id,
                "examination_code": exam.code,
                "billing_mode": billing_mode,
            }
        ),
    )
    session.add(payment)
    record_analytics_event(
        session,
        "checkout_initiated",
        examination_code=exam.code,
        metadata={"billing_mode": billing_mode},
    )
    session.commit()

    return {
        "subscription_id": sub.id,
        "examination_id": exam.id,
        "examination_code": exam.code,
        "examination_name": exam.name,
        "plan_code": PLAN_CODE,
        "plan_name": f"{exam.short_name} AI Pro",
        "amount_inr": PLAN_AMOUNT_INR,
        "amount_paise": PLAN_AMOUNT_PAISE,
        "currency": PLAN_CURRENCY,
        "billing_cycle": BILLING_CYCLE,
        "daily_test_limit": exam.daily_test_limit,
        "razorpay_key_id": key_id or "rzp_test_unconfigured",
        "razorpay_order_id": order_id if rzp_sub_id is None else None,
        "razorpay_subscription_id": rzp_sub_id,
        "gateway_mode": mode_label,
        "renewal_terms": f"Renews monthly at ₹49/month for {exam.short_name} only (up to {exam.daily_test_limit} new mock tests/day, reset midnight IST).",
    }


def verify_razorpay_payment_signature(
    *,
    razorpay_payment_id: str,
    razorpay_signature: str,
    razorpay_order_id: str | None = None,
    razorpay_subscription_id: str | None = None,
) -> bool:
    _, key_secret, _ = _razorpay_credentials()
    if not key_secret or not razorpay_payment_id or not razorpay_signature:
        return False

    if razorpay_order_id:
        msg = f"{razorpay_order_id}|{razorpay_payment_id}".encode("utf-8")
    elif razorpay_subscription_id:
        msg = f"{razorpay_payment_id}|{razorpay_subscription_id}".encode("utf-8")
    else:
        return False

    expected = hmac.new(key_secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, razorpay_signature)


def _apply_pending_exam_switch_if_present(session: Session, sub: Subscription) -> None:
    if sub.pending_examination_id is not None:
        target = session.get(StudioExamination, sub.pending_examination_id)
        if target is not None and target.is_active:
            sub.examination_id = target.id
            sub.plan_name = f"{target.short_name} AI Pro"
        sub.pending_examination_id = None
        sub.exam_switch_requested_at = None
        sub.is_legacy_all_exam = False


def activate_subscription_after_verification(
    session: Session,
    *,
    user_id: int,
    razorpay_payment_id: str,
    razorpay_signature: str,
    razorpay_order_id: str | None = None,
    razorpay_subscription_id: str | None = None,
    requested_examination_code: str | None = None,
) -> dict[str, Any]:
    """Verify HMAC signature & bound exam entitlement on server before activating."""
    if not verify_razorpay_payment_signature(
        razorpay_payment_id=razorpay_payment_id,
        razorpay_signature=razorpay_signature,
        razorpay_order_id=razorpay_order_id,
        razorpay_subscription_id=razorpay_subscription_id,
    ):
        raise ValueError("Razorpay payment signature verification failed.")

    # Replay / duplicate payment prevention
    dup_pay = session.scalar(select(Payment).where(Payment.razorpay_payment_id == razorpay_payment_id))
    if dup_pay is not None and dup_pay.status == "captured":
        sub = session.get(Subscription, dup_pay.subscription_id) if dup_pay.subscription_id else None
        ex = session.get(StudioExamination, sub.examination_id) if (sub and sub.examination_id) else None
        return {
            "already_processed": True,
            "status": sub.status if sub else "active",
            "payment_id": dup_pay.id,
            "examination_code": ex.code if ex else None,
        }

    # Prevent overlapping active subscription via concurrent verification
    already_active = get_active_subscription(session, user_id)
    if already_active is not None:
        raise EntitlementError(
            "An active subscription already exists for this student.",
            status_code=409,
            error_code="ACTIVE_SUBSCRIPTION_EXISTS",
        )

    payment: Payment | None = None
    if razorpay_order_id:
        payment = session.scalar(
            select(Payment).where(
                Payment.user_id == user_id,
                Payment.razorpay_order_id == razorpay_order_id,
            )
        )
    if payment is None and razorpay_subscription_id:
        sub_match = session.scalar(
            select(Subscription).where(
                Subscription.user_id == user_id,
                Subscription.razorpay_subscription_id == razorpay_subscription_id,
            )
        )
        if sub_match is not None:
            payment = session.scalar(
                select(Payment).where(Payment.subscription_id == sub_match.id).order_by(Payment.id.desc())
            )
    if payment is None:
        payment = session.scalar(
            select(Payment)
            .where(Payment.user_id == user_id, Payment.status == "created")
            .order_by(Payment.id.desc())
        )
    if payment is None:
        raise ValueError("Matching checkout order not found for this student.")

    # Verify server-side amount & currency invariants
    if int(payment.amount_inr) != PLAN_AMOUNT_INR or payment.currency != PLAN_CURRENCY:
        raise ValueError("Server price invariant check failed (must be ₹49 INR).")

    sub = session.get(Subscription, payment.subscription_id) if payment.subscription_id else None
    if sub is None or sub.examination_id is None:
        raise ValueError("Subscription checkout record missing bound examination ID.")

    exam = session.get(StudioExamination, sub.examination_id)
    if exam is None or not exam.is_active:
        raise ValueError("Subscribed examination is unavailable.")

    # Prevent manipulation if client tampered requested_examination_code post-checkout
    if requested_examination_code and requested_examination_code.strip().lower() != exam.code:
        raise ValueError(
            f"Examination mismatch: checkout order is locked to '{exam.code}', not '{requested_examination_code}'."
        )

    now = datetime.now(timezone.utc)
    period_end = now + timedelta(days=30)

    payment.razorpay_payment_id = razorpay_payment_id
    payment.razorpay_signature = razorpay_signature
    payment.status = "captured"

    sub.status = "active"
    sub.plan_code = PLAN_CODE
    sub.plan_name = f"{exam.short_name} AI Pro"
    sub.amount_inr = PLAN_AMOUNT_INR
    sub.currency = PLAN_CURRENCY
    sub.razorpay_payment_id = razorpay_payment_id
    sub.current_period_start = now
    sub.current_period_end = period_end
    sub.next_billing_at = period_end
    sub.cancel_at_period_end = False
    if razorpay_subscription_id:
        sub.razorpay_subscription_id = razorpay_subscription_id

    ensure_usage_allowance_for_period(session, user_id, period_start=now, period_end=period_end)
    session.add(
        AuditLog(
            actor_user_id=user_id,
            actor_role="student",
            action="subscription_activated",
            resource_type="subscription",
            resource_id=str(sub.id),
            metadata_json=json.dumps(
                {"payment_id": razorpay_payment_id, "examination_code": exam.code, "amount_inr": PLAN_AMOUNT_INR}
            ),
        )
    )
    record_analytics_event(session, "payment_verified", examination_code=exam.code)
    session.commit()
    return {
        "already_processed": False,
        "status": sub.status,
        "plan_name": sub.plan_name,
        "examination_code": exam.code,
        "examination_name": exam.name,
        "amount_inr": sub.amount_inr,
        "daily_test_limit": exam.daily_test_limit,
        "current_period_end": period_end.isoformat(),
    }


def schedule_examination_switch(
    session: Session,
    *,
    user_id: int,
    target_examination_code: str,
    confirm_switch: bool = True,
) -> dict[str, Any]:
    """Schedule examination switch for the NEXT billing cycle without interrupting current exam or double-charging."""
    if not confirm_switch:
        raise ValueError("Explicit confirmation is required before scheduling an examination change.")

    sub = get_active_subscription(session, user_id)
    if sub is None:
        raise EntitlementError(
            "An active subscription is required to schedule an examination change.",
            status_code=403,
            error_code="SUBSCRIPTION_REQUIRED",
        )

    target_exam = resolve_canonical_examination(session, target_examination_code)
    if sub.examination_id == target_exam.id:
        raise ValueError(f"You are already subscribed to {target_exam.short_name}.")

    cur_exam = session.get(StudioExamination, sub.examination_id) if sub.examination_id else None
    now = datetime.now(timezone.utc)
    sub.pending_examination_id = target_exam.id
    sub.exam_switch_requested_at = now
    session.add(
        AuditLog(
            actor_user_id=user_id,
            actor_role="student",
            action="schedule_exam_switch",
            resource_type="subscription",
            resource_id=str(sub.id),
            metadata_json=json.dumps(
                {
                    "from_exam": cur_exam.code if cur_exam else "legacy_all_exam",
                    "to_exam": target_exam.code,
                }
            ),
        )
    )
    session.commit()
    return {
        "scheduled": True,
        "current_examination_code": cur_exam.code if cur_exam else None,
        "current_examination_name": cur_exam.name if cur_exam else "Legacy All-Exam Plan",
        "pending_examination_code": target_exam.code,
        "pending_examination_name": target_exam.name,
        "effective_after": sub.current_period_end.isoformat() if sub.current_period_end else None,
        "message": (
            f"Your current {cur_exam.short_name if cur_exam else 'plan'} access remains active until your paid period ends. "
            f"{target_exam.short_name} will activate on your next verified renewal billing cycle."
        ),
    }


def cancel_scheduled_examination_switch(session: Session, *, user_id: int) -> dict[str, Any]:
    sub = get_active_subscription(session, user_id)
    if sub is None:
        raise EntitlementError("No active subscription found.", status_code=404, error_code="SUBSCRIPTION_REQUIRED")
    if sub.pending_examination_id is None:
        raise ValueError("No scheduled examination switch exists to cancel.")
    sub.pending_examination_id = None
    sub.exam_switch_requested_at = None
    session.add(
        AuditLog(
            actor_user_id=user_id,
            actor_role="student",
            action="cancel_exam_switch",
            resource_type="subscription",
            resource_id=str(sub.id),
            metadata_json="{}",
        )
    )
    session.commit()
    return {"cancelled_switch": True, "message": "Scheduled examination change cancelled."}


def process_razorpay_webhook(
    session: Session,
    *,
    raw_body: bytes,
    signature_header: str,
    event_id: str | None = None,
) -> dict[str, Any]:
    """Idempotent Razorpay webhook handler: verifies signature, preserves exam bindings, applies pending switches on renewal."""
    _, _, webhook_secret = _razorpay_credentials()
    if not webhook_secret or not signature_header:
        raise ValueError("Webhook secret or X-Razorpay-Signature missing.")

    expected = hmac.new(webhook_secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, signature_header.strip()):
        raise ValueError("Invalid Razorpay webhook signature.")

    payload = json.loads(raw_body.decode("utf-8"))
    event_type = str(payload.get("event") or "")
    resolved_event_id = event_id or payload.get("id") or hashlib.sha256(raw_body).hexdigest()[:32]

    if session.scalar(select(Payment).where(Payment.webhook_event_id == resolved_event_id)) is not None:
        return {"processed": False, "idempotent_replay": True, "event": event_type}

    entity = payload.get("payload", {})
    pay_entity = entity.get("payment", {}).get("entity", {})
    sub_entity = entity.get("subscription", {}).get("entity", {})
    refund_entity = entity.get("refund", {}).get("entity", {})

    rzp_pay_id = pay_entity.get("id") or refund_entity.get("payment_id")
    rzp_order_id = pay_entity.get("order_id")
    rzp_sub_id = sub_entity.get("id") or pay_entity.get("subscription_id")

    target_sub: Subscription | None = None
    target_pay: Payment | None = None
    if rzp_pay_id:
        target_pay = session.scalar(select(Payment).where(Payment.razorpay_payment_id == rzp_pay_id))
    if target_pay is None and rzp_order_id:
        target_pay = session.scalar(select(Payment).where(Payment.razorpay_order_id == rzp_order_id))
    if rzp_sub_id:
        target_sub = session.scalar(select(Subscription).where(Subscription.razorpay_subscription_id == rzp_sub_id))
    if target_sub is None and target_pay is not None and target_pay.subscription_id:
        target_sub = session.get(Subscription, target_pay.subscription_id)

    now = datetime.now(timezone.utc)
    if event_type in {"payment.captured", "subscription.activated", "subscription.charged"}:
        if target_sub is not None:
            # Verify paid amount matches ₹49 server price when payment entity carries amount
            amt_paise = pay_entity.get("amount")
            if amt_paise is not None and int(amt_paise) != PLAN_AMOUNT_PAISE:
                raise ValueError(f"Webhook amount mismatch: expected {PLAN_AMOUNT_PAISE} paise, got {amt_paise}.")

            if event_type == "subscription.charged" or target_sub.status in {"active", "expired", "past_due"}:
                _apply_pending_exam_switch_if_present(session, target_sub)

            target_sub.status = "active"
            target_sub.current_period_start = now
            target_sub.current_period_end = now + timedelta(days=30)
            target_sub.next_billing_at = target_sub.current_period_end
            target_sub.cancel_at_period_end = False
            if rzp_pay_id:
                target_sub.razorpay_payment_id = rzp_pay_id

            ensure_usage_allowance_for_period(
                session,
                target_sub.user_id,
                period_start=target_sub.current_period_start,
                period_end=target_sub.current_period_end,
            )
            sub_ex = session.get(StudioExamination, target_sub.examination_id) if target_sub.examination_id else None
            ev_name = "subscription_renewed" if event_type == "subscription.charged" else "payment_verified"
            record_analytics_event(session, ev_name, examination_code=sub_ex.code if sub_ex else None)
        if target_pay is not None:
            target_pay.status = "captured"
            target_pay.webhook_event_id = resolved_event_id
            if rzp_pay_id:
                target_pay.razorpay_payment_id = rzp_pay_id
        elif target_sub is not None:
            session.add(
                Payment(
                    user_id=target_sub.user_id,
                    subscription_id=target_sub.id,
                    razorpay_payment_id=rzp_pay_id,
                    razorpay_order_id=rzp_order_id,
                    amount_inr=PLAN_AMOUNT_INR,
                    currency=PLAN_CURRENCY,
                    status="captured",
                    webhook_event_id=resolved_event_id,
                    payload_json=raw_body.decode("utf-8")[:4000],
                )
            )
    elif event_type == "payment.failed":
        if target_pay is not None:
            target_pay.status = "failed"
            target_pay.webhook_event_id = resolved_event_id
        if target_sub is not None and target_sub.status == "active":
            target_sub.status = "past_due"
        record_analytics_event(session, "payment_failed")
    elif event_type in {"subscription.cancelled", "subscription.completed"}:
        if target_sub is not None:
            target_sub.status = "cancelled"
            target_sub.cancel_at_period_end = True
            target_sub.cancelled_at = now
        record_analytics_event(session, "subscription_cancelled")
    elif event_type in {"refund.processed", "payment.refunded"}:
        if target_pay is not None:
            target_pay.status = "refunded"
            target_pay.refund_id = refund_entity.get("id") or f"rfnd_{uuid.uuid4().hex[:10]}"
            target_pay.refunded_at = now
            target_pay.webhook_event_id = resolved_event_id
        if target_sub is not None:
            target_sub.status = "expired"
            target_sub.current_period_end = now

    session.commit()
    return {"processed": True, "idempotent_replay": False, "event": event_type}


def cancel_student_subscription(session: Session, user_id: int) -> dict[str, Any]:
    sub = get_active_subscription(session, user_id)
    if sub is None:
        raise ValueError("No active subscription found to cancel.")
    now = datetime.now(timezone.utc)
    sub.status = "cancelled"
    sub.cancel_at_period_end = True
    sub.cancelled_at = now
    session.add(
        AuditLog(
            actor_user_id=user_id,
            actor_role="student",
            action="subscription_cancelled",
            resource_type="subscription",
            resource_id=str(sub.id),
            metadata_json=json.dumps(
                {"retains_access_until": sub.current_period_end.isoformat() if sub.current_period_end else None}
            ),
        )
    )
    sub_ex = session.get(StudioExamination, sub.examination_id) if sub.examination_id else None
    record_analytics_event(session, "subscription_cancelled", examination_code=sub_ex.code if sub_ex else None)
    session.commit()
    return {
        "status": sub.status,
        "cancel_at_period_end": True,
        "access_retained_until": sub.current_period_end.isoformat() if sub.current_period_end else None,
        "message": "Automatic renewal cancelled. Your current examination access continues until the end of your paid billing period.",
    }
