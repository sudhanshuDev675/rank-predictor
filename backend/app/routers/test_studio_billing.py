"""Student Auth, Exam-Specific ₹49/mo Subscription Checkout, Switching, Webhooks & Daily IST Allowance API."""

from __future__ import annotations

import os
from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select

from backend.app.test_studio.auth_student import (
    GoogleAuthPayload,
    StudentLoginPayload,
    StudentSignupPayload,
    authenticate_student_email,
    check_rate_limit,
    clear_student_session_cookie,
    create_password_reset_token,
    create_student_jwt,
    delete_student_account,
    get_optional_student,
    hash_password,
    register_student_email,
    require_student,
    set_student_session_cookie,
    upsert_google_student,
    verify_google_id_token_remote,
    verify_password_reset_token,
)
from backend.app.test_studio.database import get_db_session
from backend.app.test_studio.models import (
    Payment,
    StudioExamination,
    StudentProfile,
    Subject,
    Subscription,
    User,
)
from backend.app.test_studio.subscriptions import (
    BILLING_CYCLE,
    DEFAULT_DAILY_TEST_LIMIT,
    EntitlementError,
    PLAN_AMOUNT_INR,
    PLAN_CODE,
    PLAN_CURRENCY,
    PLAN_NAME,
    activate_subscription_after_verification,
    cancel_scheduled_examination_switch,
    cancel_student_subscription,
    create_single_plan_checkout,
    ensure_usage_allowance_for_period,
    get_active_subscription,
    get_daily_usage_status,
    get_ist_date_and_next_reset,
    process_razorpay_webhook,
    record_analytics_event,
    schedule_examination_switch,
)

router = APIRouter(prefix="/api/test-studio", tags=["test-studio-auth-billing"])


class PasswordResetRequestPayload(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)


class PasswordResetConfirmPayload(BaseModel):
    token: str = Field(..., min_length=10)
    new_password: str = Field(..., min_length=8, max_length=128)


class CheckoutCreatePayload(BaseModel):
    examination_code: str = Field(..., min_length=2, max_length=48)
    confirm_selected_exam: bool = Field(False)
    plan_code: str = Field(PLAN_CODE)
    billing_mode: Literal["subscription", "order"] = "order"


class RazorpayVerifyPayload(BaseModel):
    razorpay_payment_id: str = Field(..., min_length=4, max_length=120)
    razorpay_signature: str = Field(..., min_length=10, max_length=255)
    razorpay_order_id: str | None = Field(None, max_length=120)
    razorpay_subscription_id: str | None = Field(None, max_length=120)
    examination_code: str | None = Field(None, max_length=48)


class SwitchExamPayload(BaseModel):
    target_examination_code: str = Field(..., min_length=2, max_length=48)
    confirm_switch: bool = Field(False)


def _raise_sub_http(exc: EntitlementError) -> None:
    raise HTTPException(
        status_code=exc.status_code,
        detail={"error_code": exc.error_code, "message": str(exc), **exc.extra},
    ) from exc


def _build_student_me_response(user_id: int) -> dict[str, Any]:
    with get_db_session() as session:
        user = session.get(User, user_id)
        if user is None or not user.is_active or user.deleted_at is not None:
            raise HTTPException(status_code=401, detail="Account inactive or deleted.")
        profile = session.get(StudentProfile, user.id)
        active_sub = get_active_subscription(session, user.id)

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

        # Resolve daily allowance cleanly for the active exam (or preferred exam if legacy all-exam subscriber)
        daily_usage = None
        if active_sub is not None:
            target_eid = active_sub.examination_id
            if target_eid is None and profile and profile.preferred_exam_code:
                pref = session.scalar(
                    select(StudioExamination).where(StudioExamination.code == profile.preferred_exam_code)
                )
                target_eid = pref.id if pref else None
            if target_eid is not None:
                daily_usage = get_daily_usage_status(session, user_id=user.id, examination_id=target_eid)

        allowance = (
            ensure_usage_allowance_for_period(
                session,
                user.id,
                period_start=active_sub.current_period_start,
                period_end=active_sub.current_period_end,
            )
            if active_sub is not None
            else None
        )

        legacy_notice = None
        if active_sub is not None and active_sub.is_legacy_all_exam:
            end_str = (
                active_sub.current_period_end.strftime("%d %b %Y")
                if active_sub.current_period_end
                else "the end of your billing period"
            )
            legacy_notice = (
                f"You are on a legacy all-exam subscription whose full access is preserved until {end_str}. "
                f"Please select your primary exam for your next ₹49/month renewal cycle ({DEFAULT_DAILY_TEST_LIMIT} new mock tests daily)."
            )

        return {
            "user": {
                "id": user.id,
                "email": user.email,
                "role": user.role,
                "auth_provider": user.auth_provider,
                "display_name": profile.display_name if profile else None,
                "preferred_exam_code": (
                    sub_exam.code if sub_exam else (profile.preferred_exam_code if profile else None)
                ),
                "target_rank": profile.target_rank if profile else None,
                "target_college_id": profile.target_college_id if profile else None,
                "preferred_language": profile.preferred_language if profile else "en",
            },
            "subscription": (
                {
                    "active": True,
                    "plan_code": active_sub.plan_code,
                    "plan_name": active_sub.plan_name,
                    "amount_inr": active_sub.amount_inr,
                    "currency": active_sub.currency,
                    "status": active_sub.status,
                    "is_legacy_all_exam": active_sub.is_legacy_all_exam,
                    "legacy_migration_notice": legacy_notice,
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
                    "cancel_at_period_end": active_sub.cancel_at_period_end,
                    "current_period_start": active_sub.current_period_start.isoformat()
                    if active_sub.current_period_start
                    else None,
                    "current_period_end": active_sub.current_period_end.isoformat()
                    if active_sub.current_period_end
                    else None,
                    "next_billing_at": (
                        active_sub.next_billing_at.isoformat()
                        if active_sub.next_billing_at
                        else (active_sub.current_period_end.isoformat() if active_sub.current_period_end else None)
                    ),
                }
                if active_sub is not None
                else {
                    "active": False,
                    "plan_code": PLAN_CODE,
                    "plan_name": PLAN_NAME,
                    "amount_inr": PLAN_AMOUNT_INR,
                    "currency": PLAN_CURRENCY,
                    "status": "none",
                    "subscribed_examination": None,
                    "pending_examination": None,
                    "is_legacy_all_exam": False,
                    "legacy_migration_notice": None,
                }
            ),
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
                    "fresh_ai_questions_used": allowance.fresh_ai_questions_used,
                    "regenerations_remaining": max(0, allowance.regenerations_limit - allowance.regenerations_used),
                    "regenerations_limit": allowance.regenerations_limit,
                    "explanations_remaining": max(0, allowance.explanations_limit - allowance.explanations_used),
                    "explanations_limit": allowance.explanations_limit,
                    "bank_practice_remaining": max(0, allowance.bank_practice_limit - allowance.bank_practice_used),
                    "bank_practice_limit": allowance.bank_practice_limit,
                    "period_end": allowance.period_end.isoformat(),
                }
                if allowance is not None
                else None
            ),
        }


@router.get("/pricing")
def get_exam_specific_pricing(response: Response) -> dict[str, Any]:
    """Single ₹49/month per-exam subscription built dynamically from registered active examinations."""
    response.headers["Cache-Control"] = "public, max-age=30"
    response.headers["Vercel-CDN-Cache-Control"] = "public, s-maxage=120"
    with get_db_session() as session:
        exams = session.scalars(
            select(StudioExamination).where(StudioExamination.is_active.is_(True)).order_by(StudioExamination.id.asc())
        ).all()
        subjects_by_exam: dict[int, list[Subject]] = {}
        if exams:
            for subject in session.scalars(
                select(Subject)
                .where(Subject.examination_id.in_([exam.id for exam in exams]))
                .order_by(Subject.examination_id, Subject.display_order, Subject.id)
            ):
                subjects_by_exam.setdefault(subject.examination_id, []).append(subject)
        exam_cards = []
        for ex in exams:
            subjects = subjects_by_exam.get(ex.id, [])
            seen_subject_codes: set[str] = set()
            unique_subjects: list[dict[str, str]] = []
            for s in subjects:
                if s.code not in seen_subject_codes:
                    seen_subject_codes.add(s.code)
                    unique_subjects.append({"code": s.code, "name": s.name})
            exam_cards.append(
                {
                    "examination_code": ex.code,
                    "name": ex.name,
                    "short_name": ex.short_name,
                    "conducting_body": ex.conducting_body,
                    "description": ex.description,
                    "subjects": unique_subjects,
                    "test_types": [
                        "Chapter-wise Tests",
                        "Subject-wise Tests",
                        "Full Syllabus Mock Tests",
                        "Weak Chapter & Custom Practice",
                    ],
                    "amount_inr": PLAN_AMOUNT_INR,
                    "currency": PLAN_CURRENCY,
                    "billing_cycle": BILLING_CYCLE,
                    "daily_test_limit": ex.daily_test_limit or DEFAULT_DAILY_TEST_LIMIT,
                    "cta_label": f"Subscribe to {ex.short_name} — ₹49/month",
                }
            )

    return {
        "headline": "Your Exam. Your AI Preparation. Just ₹49/month.",
        "subheading": f"Choose your competitive examination and generate up to {DEFAULT_DAILY_TEST_LIMIT} personalized mock tests every day.",
        "plans": [
            {
                "plan_code": PLAN_CODE,
                "plan_name": PLAN_NAME,
                "amount_inr": PLAN_AMOUNT_INR,
                "currency": PLAN_CURRENCY,
                "billing_cycle": BILLING_CYCLE,
                "daily_test_limit": DEFAULT_DAILY_TEST_LIMIT,
                "reset_timezone": "Asia/Kolkata",
                "cta_label": "Choose Your Exam & Subscribe — ₹49/month",
                "includes_one_selected_exam_only": True,
                "terms": (
                    f"₹49/month covers ONE selected examination only and unlocks up to {DEFAULT_DAILY_TEST_LIMIT} newly generated mock tests per day "
                    "(resets midnight IST; unused tests do not carry forward). One active exam subscription per student at a time. "
                    "You may schedule an examination change for your next billing period or cancel anytime while keeping access until your paid period ends."
                ),
                "features": [
                    f"Dedicated access to your chosen examination ({DEFAULT_DAILY_TEST_LIMIT} new mock tests every day)",
                    "Chapter-wise, Topic-wise, Subject-wise & Full-Length Practice Tests",
                    "Detailed Solutions, Answer Keys & A4 Printable PDFs",
                    "Online Timed Mock Engine, Analytics & Mistake Notebook",
                    "Switch your selected examination cleanly at your next billing cycle",
                ],
            }
        ],
        "exam_cards": exam_cards,
        "free_demo_available": True,
        "google_oauth_configured": bool(os.environ.get("GOOGLE_CLIENT_ID", "").strip()),
    }


@router.post("/auth/signup")
def student_signup(
    payload: StudentSignupPayload,
    request: Request,
    response: Response,
) -> dict[str, Any]:
    client_ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "local")).split(",")[0].strip()
    check_rate_limit(f"signup:{client_ip}", max_requests=25, window_seconds=300)
    with get_db_session() as session:
        try:
            user = register_student_email(session, payload)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        token = create_student_jwt(user)
        set_student_session_cookie(response, token, request=request)
        uid = user.id
    return _build_student_me_response(uid)


@router.post("/auth/login")
def student_login(
    payload: StudentLoginPayload,
    request: Request,
    response: Response,
) -> dict[str, Any]:
    client_ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "local")).split(",")[0].strip()
    check_rate_limit(f"login:{client_ip}", max_requests=40, window_seconds=300)
    with get_db_session() as session:
        try:
            user = authenticate_student_email(session, payload)
        except ValueError as exc:
            raise HTTPException(status_code=401, detail=str(exc)) from exc
        token = create_student_jwt(user)
        set_student_session_cookie(response, token, request=request)
        uid = user.id
    return _build_student_me_response(uid)


@router.post("/auth/google")
def student_google_auth(
    payload: GoogleAuthPayload,
    request: Request,
    response: Response,
) -> dict[str, Any]:
    try:
        claims = verify_google_id_token_remote(payload.id_token)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    with get_db_session() as session:
        try:
            user = upsert_google_student(session, claims, payload)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        token = create_student_jwt(user)
        set_student_session_cookie(response, token, request=request)
        uid = user.id
    return _build_student_me_response(uid)


@router.post("/auth/password-reset/request")
def request_password_reset(payload: PasswordResetRequestPayload, request: Request) -> dict[str, Any]:
    client_ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "local")).split(",")[0].strip()
    check_rate_limit(f"pwdreset:{client_ip}", max_requests=15, window_seconds=300)
    clean_email = payload.email.strip().lower()
    with get_db_session() as session:
        user = session.scalar(select(User).where(User.email == clean_email, User.is_active.is_(True)))
        reset_token = create_password_reset_token(user) if user is not None else None
        out: dict[str, Any] = {
            "requested": True,
            "message": "If an active account exists for this email, password reset instructions have been prepared.",
        }
        if reset_token and os.environ.get("TEST_STUDIO_EXPOSE_RESET_TOKEN", "").lower() in {"1", "true", "yes"}:
            out["dev_reset_token"] = reset_token
        return out


@router.post("/auth/password-reset/confirm")
def confirm_password_reset(payload: PasswordResetConfirmPayload) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            user = verify_password_reset_token(session, payload.token)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        user.password_hash = hash_password(payload.new_password)
        session.commit()
        return {"reset": True, "message": "Password updated successfully. You can now sign in."}


@router.post("/auth/logout")
def student_logout(response: Response) -> dict[str, Any]:
    clear_student_session_cookie(response)
    return {"authenticated": False}


@router.get("/auth/me")
def get_current_student_profile(
    student: dict[str, Any] | None = Depends(get_optional_student),
) -> dict[str, Any]:
    if student is None:
        return {"authenticated": False, "user": None, "subscription": None, "daily_usage": None, "usage_allowance": None}
    data = _build_student_me_response(student["id"])
    data["authenticated"] = True
    return data


@router.delete("/auth/account")
def delete_current_student_account(
    response: Response,
    student: dict[str, Any] = Depends(require_student),
) -> dict[str, Any]:
    with get_db_session() as session:
        delete_student_account(session, student["id"])
    clear_student_session_cookie(response)
    return {"deleted": True, "message": "Account deactivated and personal data anonymized cleanly."}


@router.post("/billing/checkout")
def create_pro_checkout(
    payload: CheckoutCreatePayload,
    student: dict[str, Any] = Depends(require_student),
) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return create_single_plan_checkout(
                session,
                student["id"],
                examination_code=payload.examination_code,
                confirm_selected_exam=payload.confirm_selected_exam,
                plan_code=payload.plan_code,
                billing_mode=payload.billing_mode,
            )
        except EntitlementError as exc:
            _raise_sub_http(exc)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/billing/verify")
def verify_pro_checkout_payment(
    payload: RazorpayVerifyPayload,
    student: dict[str, Any] = Depends(require_student),
) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return activate_subscription_after_verification(
                session,
                user_id=student["id"],
                razorpay_payment_id=payload.razorpay_payment_id,
                razorpay_signature=payload.razorpay_signature,
                razorpay_order_id=payload.razorpay_order_id,
                razorpay_subscription_id=payload.razorpay_subscription_id,
                requested_examination_code=payload.examination_code,
            )
        except EntitlementError as exc:
            _raise_sub_http(exc)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/billing/switch-exam")
def schedule_exam_switch_endpoint(
    payload: SwitchExamPayload,
    student: dict[str, Any] = Depends(require_student),
) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return schedule_examination_switch(
                session,
                user_id=student["id"],
                target_examination_code=payload.target_examination_code,
                confirm_switch=payload.confirm_switch,
            )
        except EntitlementError as exc:
            _raise_sub_http(exc)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.delete("/billing/switch-exam")
def cancel_exam_switch_endpoint(student: dict[str, Any] = Depends(require_student)) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return cancel_scheduled_examination_switch(session, user_id=student["id"])
        except EntitlementError as exc:
            _raise_sub_http(exc)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/billing/cancel")
def cancel_pro_subscription(student: dict[str, Any] = Depends(require_student)) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return cancel_student_subscription(session, student["id"])
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/billing/history")
def get_student_billing_history(student: dict[str, Any] = Depends(require_student)) -> dict[str, Any]:
    with get_db_session() as session:
        exam_map = {e.id: e for e in session.scalars(select(StudioExamination)).all()}
        subs = session.scalars(
            select(Subscription)
            .where(Subscription.user_id == student["id"])
            .order_by(Subscription.created_at.desc(), Subscription.id.desc())
        ).all()
        pays = session.scalars(
            select(Payment)
            .where(Payment.user_id == student["id"])
            .order_by(Payment.created_at.desc(), Payment.id.desc())
        ).all()
        return {
            "subscriptions": [
                {
                    "id": s.id,
                    "plan_code": s.plan_code,
                    "plan_name": s.plan_name,
                    "examination_code": exam_map[s.examination_id].code if s.examination_id in exam_map else None,
                    "examination_name": exam_map[s.examination_id].name if s.examination_id in exam_map else None,
                    "pending_examination_code": (
                        exam_map[s.pending_examination_id].code if s.pending_examination_id in exam_map else None
                    ),
                    "amount_inr": s.amount_inr,
                    "status": s.status,
                    "cancel_at_period_end": s.cancel_at_period_end,
                    "current_period_start": s.current_period_start.isoformat() if s.current_period_start else None,
                    "current_period_end": s.current_period_end.isoformat() if s.current_period_end else None,
                }
                for s in subs
            ],
            "payments": [
                {
                    "id": p.id,
                    "razorpay_order_id": p.razorpay_order_id,
                    "razorpay_payment_id": p.razorpay_payment_id,
                    "amount_inr": p.amount_inr,
                    "currency": p.currency,
                    "status": p.status,
                    "refund_id": p.refund_id,
                    "created_at": p.created_at.isoformat() if p.created_at else None,
                }
                for p in pays
            ],
        }


class PrivacyAnalyticsPayload(BaseModel):
    event_name: Literal[
        "homepage_viewed",
        "hero_cta_clicked",
        "exam_selected",
        "subject_selected",
        "prompt_suggested",
        "demo_started",
        "demo_completed",
        "results_viewed",
        "pricing_viewed",
        "checkout_initiated",
        "payment_verified",
        "subscription_renewed",
        "subscription_cancelled",
        "daily_challenge_submitted",
    ]
    examination_code: str | None = Field(None, max_length=48)
    variant: str | None = Field(None, max_length=32)


@router.post("/analytics/event")
def record_privacy_analytics(payload: PrivacyAnalyticsPayload) -> dict[str, Any]:
    return record_privacy_events([payload])


@router.post("/analytics/events")
def record_privacy_events(payloads: list[PrivacyAnalyticsPayload]) -> dict[str, Any]:
    """Record strictly PII-free conversion/engagement counters without cookies or IP storage."""
    if not 1 <= len(payloads) <= 10:
        raise HTTPException(status_code=422, detail="Expected 1 to 10 events.")
    with get_db_session() as session:
        for payload in payloads:
            record_analytics_event(
                session,
                payload.event_name,
                examination_code=payload.examination_code.strip().lower() if payload.examination_code else None,
                metadata={"variant": payload.variant.strip()} if payload.variant else None,
            )
        session.commit()
    return {"recorded": True}


@router.post("/webhooks/razorpay")
async def razorpay_webhook_endpoint(
    request: Request,
    x_razorpay_signature: str = Header(default=""),
    x_razorpay_event_id: str | None = Header(default=None),
) -> dict[str, Any]:
    raw_body = await request.body()
    with get_db_session() as session:
        try:
            return process_razorpay_webhook(
                session,
                raw_body=raw_body,
                signature_header=x_razorpay_signature,
                event_id=x_razorpay_event_id,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
