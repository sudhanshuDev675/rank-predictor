"""Student Authentication, Single ₹49/mo ExamRank AI Pro Plan, Razorpay Checkout & Webhooks, and Usage Allowances."""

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
from backend.app.test_studio.models import Payment, StudentProfile, Subscription, User
from backend.app.test_studio.subscriptions import (
    BILLING_CYCLE,
    PLAN_AMOUNT_INR,
    PLAN_CODE,
    PLAN_CURRENCY,
    PLAN_NAME,
    activate_subscription_after_verification,
    cancel_student_subscription,
    create_single_plan_checkout,
    ensure_usage_allowance_for_period,
    get_active_subscription,
    process_razorpay_webhook,
)

router = APIRouter(prefix="/api/test-studio", tags=["test-studio-auth-billing"])


class PasswordResetRequestPayload(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)


class PasswordResetConfirmPayload(BaseModel):
    token: str = Field(..., min_length=10)
    new_password: str = Field(..., min_length=8, max_length=128)


class CheckoutCreatePayload(BaseModel):
    plan_code: str = Field(PLAN_CODE)
    billing_mode: Literal["subscription", "order"] = "order"


class RazorpayVerifyPayload(BaseModel):
    razorpay_payment_id: str = Field(..., min_length=4, max_length=120)
    razorpay_signature: str = Field(..., min_length=10, max_length=255)
    razorpay_order_id: str | None = Field(None, max_length=120)
    razorpay_subscription_id: str | None = Field(None, max_length=120)


def _build_student_me_response(user_id: int) -> dict[str, Any]:
    with get_db_session() as session:
        user = session.get(User, user_id)
        if user is None or not user.is_active or user.deleted_at is not None:
            raise HTTPException(status_code=401, detail="Account inactive or deleted.")
        profile = session.get(StudentProfile, user.id)
        active_sub = get_active_subscription(session, user.id)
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
        return {
            "user": {
                "id": user.id,
                "email": user.email,
                "role": user.role,
                "auth_provider": user.auth_provider,
                "display_name": profile.display_name if profile else None,
                "preferred_exam_code": profile.preferred_exam_code if profile else None,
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
                    "cancel_at_period_end": active_sub.cancel_at_period_end,
                    "current_period_start": active_sub.current_period_start.isoformat()
                    if active_sub.current_period_start
                    else None,
                    "current_period_end": active_sub.current_period_end.isoformat()
                    if active_sub.current_period_end
                    else None,
                }
                if active_sub is not None
                else {
                    "active": False,
                    "plan_code": PLAN_CODE,
                    "plan_name": PLAN_NAME,
                    "amount_inr": PLAN_AMOUNT_INR,
                    "currency": PLAN_CURRENCY,
                    "status": "none",
                }
            ),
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
def get_single_subscription_plan() -> dict[str, Any]:
    """Single ₹49/month plan — zero additional paid tiers, credit packs, or institutional plans."""
    return {
        "plans": [
            {
                "plan_code": PLAN_CODE,
                "plan_name": PLAN_NAME,
                "amount_inr": PLAN_AMOUNT_INR,
                "currency": PLAN_CURRENCY,
                "billing_cycle": BILLING_CYCLE,
                "cta_label": "Start Practicing for ₹49/month",
                "includes_all_exams": True,
                "terms": "Renews monthly at ₹49/month including applicable gateway charges. Cancel anytime from Account Settings; access continues until the end of your paid billing period.",
                "features": [
                    "All 12+ examinations (JEE, NEET, GATE CS/ECE/EE, CAT, CLAT, UPSC, CUET, UGC NET, SSC CGL)",
                    "Chapter-wise, Topic-wise, Subject-wise & Full Syllabus Mock Tests",
                    "AI question assembly, Answer Keys & Step-by-Step Solutions",
                    "Printable A4 PDFs (Sets A-D, Single & Two-Column layouts)",
                    "Online CBT Mock Tests, Analytics & AI Mistake Notebook",
                    "Rank Predictor & College Predictor integration",
                ],
            }
        ],
        "free_demo_available": True,
        "google_oauth_configured": bool(os.environ.get("GOOGLE_CLIENT_ID", "").strip()),
    }


@router.post("/auth/signup")
def student_signup(
    payload: StudentSignupPayload,
    request: Request,
    response: Response,
) -> dict[str, Any]:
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
def request_password_reset(payload: PasswordResetRequestPayload) -> dict[str, Any]:
    clean_email = payload.email.strip().lower()
    with get_db_session() as session:
        user = session.scalar(select(User).where(User.email == clean_email, User.is_active.is_(True)))
        # Never confirm account existence to anonymous callers in production; only expose preview token if explicit dev mode flag enabled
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
        return {"authenticated": False, "user": None, "subscription": None, "usage_allowance": None}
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
                plan_code=payload.plan_code,
                billing_mode=payload.billing_mode,
            )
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
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc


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
