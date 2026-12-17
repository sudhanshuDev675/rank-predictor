"""Single Paid Subscription (ExamRank AI Pro — ₹49/mo), Razorpay Checkout/Webhooks, and Atomic Fair Usage Allowances."""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.test_studio.models import (
    AuditLog,
    Payment,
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

# Administrator-configurable monthly fair-usage limits for ExamRank AI Pro (₹49/mo)
DEFAULT_FAIR_USAGE_CONFIG: dict[str, int] = {
    "fresh_ai_questions_limit": 120,
    "regenerations_limit": 20,
    "explanations_limit": 80,
    "bank_practice_limit": 2500,
    "max_concurrent_jobs_per_user": 2,
}

_RUNTIME_FAIR_USAGE_CONFIG = dict(DEFAULT_FAIR_USAGE_CONFIG)


def get_fair_usage_config() -> dict[str, int]:
    return dict(_RUNTIME_FAIR_USAGE_CONFIG)


def update_fair_usage_config(updates: dict[str, int]) -> dict[str, int]:
    for key in DEFAULT_FAIR_USAGE_CONFIG:
        if key in updates and isinstance(updates[key], int) and updates[key] > 0:
            _RUNTIME_FAIR_USAGE_CONFIG[key] = updates[key]
    return dict(_RUNTIME_FAIR_USAGE_CONFIG)


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def expire_elapsed_subscriptions(session: Session, user_id: int | None = None) -> int:
    """Transition elapsed active/cancelled subscriptions into 'expired' when period_end has passed."""
    now = datetime.now(timezone.utc)
    q = select(Subscription).where(Subscription.status.in_(["active", "cancelled"]))
    if user_id is not None:
        q = q.where(Subscription.user_id == user_id)
    rows = session.scalars(q).all()
    changed = 0
    for sub in rows:
        end = _as_utc(sub.current_period_end)
        if end is not None and end <= now:
            sub.status = "expired"
            changed += 1
    if changed:
        session.commit()
    return changed


def get_active_subscription(session: Session, user_id: int) -> Subscription | None:
    expire_elapsed_subscriptions(session, user_id=user_id)
    now = datetime.now(timezone.utc)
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
        if sub.status == "active" and (end is None or end > now):
            return sub
        if sub.status == "cancelled" and sub.cancel_at_period_end and end is not None and end > now:
            return sub
    return None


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


class EntitlementError(Exception):
    def __init__(self, message: str, status_code: int = 403) -> None:
        super().__init__(message)
        self.status_code = status_code


class UsageAllowanceExceededError(Exception):
    pass


def enforce_student_entitlement(
    session: Session,
    *,
    user_id: int | None,
    is_demo: bool = False,
) -> Subscription | None:
    """Strict server-side access control enforcing the single ₹49/month plan."""
    if is_demo:
        return None
    if user_id is None:
        raise EntitlementError(
            "Sign in and subscribe to ExamRank AI Pro (₹49/month) to generate personalized papers, or try the free demo test.",
            status_code=401,
        )
    sub = get_active_subscription(session, user_id)
    if sub is None:
        raise EntitlementError(
            "ExamRank AI Pro (₹49/month) is required to unlock full test generation across all 12+ examinations.",
            status_code=403,
        )
    return sub


AllowanceKind = Literal["fresh_ai_questions", "regenerations", "explanations", "bank_practice"]


def reserve_usage_allowance(
    session: Session,
    user_id: int,
    kind: AllowanceKind,
    units: int = 1,
) -> UsageAllowance:
    """Atomically reserve allowance before starting an expensive operation; release on failure."""
    if units <= 0:
        return ensure_usage_allowance_for_period(session, user_id)
    sub = get_active_subscription(session, user_id)
    if sub is None:
        raise EntitlementError("Active ExamRank AI Pro (₹49/month) subscription required.", status_code=403)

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
                f"Monthly fresh AI generation allowance reached ({row.fresh_ai_questions_used}/{row.fresh_ai_questions_limit}). "
                "You can continue unlimited practice using verified existing question bank papers within fair usage limits."
            )
        row.fresh_ai_questions_reserved += units
    elif kind == "regenerations":
        if row.regenerations_limit - row.regenerations_used < units:
            raise UsageAllowanceExceededError("Monthly question regeneration allowance reached.")
        row.regenerations_used += units
    elif kind == "explanations":
        if row.explanations_limit - row.explanations_used < units:
            raise UsageAllowanceExceededError("Monthly AI explanation allowance reached.")
        row.explanations_used += units
    elif kind == "bank_practice":
        if row.bank_practice_limit - row.bank_practice_used < units:
            raise UsageAllowanceExceededError("Monthly fair-usage question-bank practice cap reached.")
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


def create_single_plan_checkout(
    session: Session,
    user_id: int,
    *,
    plan_code: str = PLAN_CODE,
    billing_mode: Literal["subscription", "order"] = "order",
) -> dict[str, Any]:
    """Create a Razorpay order or recurring subscription strictly for ExamRank AI Pro (₹49/mo)."""
    if plan_code != PLAN_CODE:
        raise ValueError(f"Only one subscription plan is supported: '{PLAN_CODE}' (₹49/month).")

    existing_active = get_active_subscription(session, user_id)
    if existing_active is not None:
        raise ValueError(
            "You already have an active ExamRank AI Pro subscription. Duplicate subscriptions are prevented."
        )

    user = session.get(User, user_id)
    if user is None:
        raise ValueError("Student account not found.")

    key_id, key_secret, _ = _razorpay_credentials()
    plan_id_env = os.environ.get("RAZORPAY_PLAN_ID_PRO_49", "").strip()

    sub = Subscription(
        user_id=user.id,
        plan_code=PLAN_CODE,
        plan_name=PLAN_NAME,
        amount_inr=PLAN_AMOUNT_INR,
        currency=PLAN_CURRENCY,
        billing_cycle=BILLING_CYCLE,
        status="created",
        razorpay_plan_id=plan_id_env or None,
    )
    session.add(sub)
    session.flush()

    order_id = f"order_{uuid.uuid4().hex[:14]}"
    rzp_sub_id: str | None = None
    client = _get_razorpay_client()
    mode_label = "test_stub"

    if client is not None and not key_id.startswith("rzp_test_stub"):
        mode_label = "live_razorpay" if key_id.startswith("rzp_live_") else "razorpay_test"
        if billing_mode == "subscription" and plan_id_env:
            remote_sub = client.subscription.create(
                {
                    "plan_id": plan_id_env,
                    "customer_notify": 1,
                    "total_count": 120,
                    "notes": {"user_id": str(user.id), "plan_code": PLAN_CODE},
                }
            )
            rzp_sub_id = str(remote_sub["id"])
            sub.razorpay_subscription_id = rzp_sub_id
        else:
            remote_order = client.order.create(
                {
                    "amount": PLAN_AMOUNT_PAISE,
                    "currency": PLAN_CURRENCY,
                    "receipt": f"er_pro_{user.id}_{sub.id}",
                    "notes": {"user_id": str(user.id), "plan_code": PLAN_CODE},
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
        payload_json=json.dumps({"plan_code": PLAN_CODE, "billing_mode": billing_mode}),
    )
    session.add(payment)
    session.commit()

    return {
        "subscription_id": sub.id,
        "plan_code": PLAN_CODE,
        "plan_name": PLAN_NAME,
        "amount_inr": PLAN_AMOUNT_INR,
        "amount_paise": PLAN_AMOUNT_PAISE,
        "currency": PLAN_CURRENCY,
        "billing_cycle": BILLING_CYCLE,
        "razorpay_key_id": key_id or "rzp_test_unconfigured",
        "razorpay_order_id": order_id if rzp_sub_id is None else None,
        "razorpay_subscription_id": rzp_sub_id,
        "gateway_mode": mode_label,
        "renewal_terms": "Renews monthly at ₹49/month until cancelled. Cancel anytime; access continues through the end of the paid period.",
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


def activate_subscription_after_verification(
    session: Session,
    *,
    user_id: int,
    razorpay_payment_id: str,
    razorpay_signature: str,
    razorpay_order_id: str | None = None,
    razorpay_subscription_id: str | None = None,
) -> dict[str, Any]:
    """Verify Razorpay HMAC signature on server before activating ExamRank AI Pro; prevent replay/duplicates."""
    if not verify_razorpay_payment_signature(
        razorpay_payment_id=razorpay_payment_id,
        razorpay_signature=razorpay_signature,
        razorpay_order_id=razorpay_order_id,
        razorpay_subscription_id=razorpay_subscription_id,
    ):
        raise ValueError("Razorpay payment signature verification failed.")

    # Prevent duplicate processing of the same payment_id
    dup_pay = session.scalar(select(Payment).where(Payment.razorpay_payment_id == razorpay_payment_id))
    if dup_pay is not None and dup_pay.status == "captured":
        sub = session.get(Subscription, dup_pay.subscription_id) if dup_pay.subscription_id else None
        return {"already_processed": True, "status": sub.status if sub else "active", "payment_id": dup_pay.id}

    payment: Payment | None = None
    if razorpay_order_id:
        payment = session.scalar(
            select(Payment).where(
                Payment.user_id == user_id,
                Payment.razorpay_order_id == razorpay_order_id,
            )
        )
    if payment is None:
        payment = session.scalar(
            select(Payment)
            .where(Payment.user_id == user_id, Payment.status == "created")
            .order_by(Payment.id.desc())
        )
    if payment is None:
        raise ValueError("Matching checkout order not found for this student.")

    now = datetime.now(timezone.utc)
    period_end = now + timedelta(days=30)

    payment.razorpay_payment_id = razorpay_payment_id
    payment.razorpay_signature = razorpay_signature
    payment.status = "captured"

    sub = session.get(Subscription, payment.subscription_id) if payment.subscription_id else None
    if sub is None:
        sub = Subscription(
            user_id=user_id,
            plan_code=PLAN_CODE,
            plan_name=PLAN_NAME,
            amount_inr=PLAN_AMOUNT_INR,
            currency=PLAN_CURRENCY,
            billing_cycle=BILLING_CYCLE,
        )
        session.add(sub)
        session.flush()
        payment.subscription_id = sub.id

    sub.status = "active"
    sub.current_period_start = now
    sub.current_period_end = period_end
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
            metadata_json=json.dumps({"payment_id": razorpay_payment_id, "amount_inr": PLAN_AMOUNT_INR}),
        )
    )
    session.commit()
    return {
        "already_processed": False,
        "status": sub.status,
        "plan_name": sub.plan_name,
        "amount_inr": sub.amount_inr,
        "current_period_end": period_end.isoformat(),
    }


def process_razorpay_webhook(
    session: Session,
    *,
    raw_body: bytes,
    signature_header: str,
    event_id: str | None = None,
) -> dict[str, Any]:
    """Idempotent Razorpay webhook verifier handling renewal, failure, cancellation, and refund."""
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
            target_sub.status = "active"
            target_sub.current_period_start = now
            target_sub.current_period_end = now + timedelta(days=30)
            target_sub.cancel_at_period_end = False
            ensure_usage_allowance_for_period(
                session,
                target_sub.user_id,
                period_start=target_sub.current_period_start,
                period_end=target_sub.current_period_end,
            )
        if target_pay is not None:
            target_pay.status = "captured"
            target_pay.webhook_event_id = resolved_event_id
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
    elif event_type in {"subscription.cancelled", "subscription.completed"}:
        if target_sub is not None:
            target_sub.status = "cancelled"
            target_sub.cancel_at_period_end = True
            target_sub.cancelled_at = now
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
            metadata_json=json.dumps({"retains_access_until": sub.current_period_end.isoformat() if sub.current_period_end else None}),
        )
    )
    session.commit()
    return {
        "status": sub.status,
        "cancel_at_period_end": True,
        "access_retained_until": sub.current_period_end.isoformat() if sub.current_period_end else None,
        "message": "Recurring renewal cancelled. You retain full access until the end of your current paid billing period.",
    }
