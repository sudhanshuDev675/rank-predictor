"""Minimal Student Authentication (Email, Google OAuth, Password Reset, HttpOnly JWT, DPDP Consent, Account Deletion)."""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Any

import jwt
from fastapi import Cookie, Depends, Header, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.test_studio.database import get_db_session
from backend.app.test_studio.models import AuditLog, StudentProfile, Subscription, User

STUDENT_COOKIE_NAME = "ts_student_session"
SESSION_TTL_SECONDS = 60 * 60 * 24 * 7  # 7 days
RESET_TOKEN_TTL_SECONDS = 60 * 30  # 30 minutes


def _get_jwt_secret() -> bytes:
    secret = (
        os.environ.get("AUTH_SECRET")
        or os.environ.get("RANK_PREDICTOR_SESSION_SECRET")
        or os.environ.get("RANK_PREDICTOR_ADMIN_KEY")
        or "examrank-dev-auth-secret-change-in-prod"
    ).strip()
    raw = secret.encode("utf-8")
    if len(raw) < 32:
        return hashlib.sha256(raw).digest()
    return raw


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1)
    return f"scrypt${salt.hex()}${derived.hex()}"


def verify_password(password: str, stored_hash: str | None) -> bool:
    if not stored_hash or not stored_hash.startswith("scrypt$"):
        return False
    parts = stored_hash.split("$")
    if len(parts) != 3:
        return False
    try:
        salt = bytes.fromhex(parts[1])
        expected = bytes.fromhex(parts[2])
    except ValueError:
        return False
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1)
    return hmac.compare_digest(derived, expected)


def create_student_jwt(user: User, ttl_seconds: int = SESSION_TTL_SECONDS) -> str:
    now = int(time.time())
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "iat": now,
        "exp": now + ttl_seconds,
    }
    return jwt.encode(payload, _get_jwt_secret(), algorithm="HS256")


def decode_student_jwt(token: str) -> dict[str, Any] | None:
    if not token:
        return None
    try:
        payload = jwt.decode(token, _get_jwt_secret(), algorithms=["HS256"])
        return payload
    except jwt.PyJWTError:
        return None


def set_student_session_cookie(response: Response, token: str, request: Request | None = None) -> None:
    is_https = False
    if request is not None:
        proto = request.headers.get("x-forwarded-proto", request.url.scheme)
        is_https = proto == "https"
    response.set_cookie(
        key=STUDENT_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=is_https,
        max_age=SESSION_TTL_SECONDS,
        path="/",
    )


def clear_student_session_cookie(response: Response) -> None:
    response.delete_cookie(key=STUDENT_COOKIE_NAME, path="/")


def verify_google_id_token_remote(id_token: str) -> dict[str, Any]:
    """Verify a Google OAuth ID token against Google's tokeninfo endpoint."""
    client_id = os.environ.get("GOOGLE_CLIENT_ID", "").strip()
    url = f"https://oauth2.googleapis.com/tokeninfo?id_token={urllib.parse.quote(id_token)}"  # type: ignore[attr-defined]
    req = urllib.request.Request(url, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=10.0) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.URLError as exc:
        raise ValueError(f"Google ID token verification failed: {exc}") from exc

    if client_id and data.get("aud") != client_id:
        raise ValueError("Google token audience mismatch.")
    if not data.get("email") or not data.get("sub"):
        raise ValueError("Google token missing verified email or subject.")
    return data


def create_password_reset_token(user: User) -> str:
    exp = int(time.time()) + RESET_TOKEN_TTL_SECONDS
    pwd_sig = (user.password_hash or "")[-12:]
    msg = f"reset:{user.id}:{user.email}:{pwd_sig}:{exp}".encode("utf-8")
    sig = hmac.new(_get_jwt_secret(), msg, hashlib.sha256).hexdigest()
    return f"{user.id}.{exp}.{sig}"


def verify_password_reset_token(session: Session, token: str) -> User:
    parts = token.strip().split(".")
    if len(parts) != 3:
        raise ValueError("Invalid password reset token format.")
    try:
        uid = int(parts[0])
        exp = int(parts[1])
    except ValueError as exc:
        raise ValueError("Malformed password reset token.") from exc

    if exp < int(time.time()):
        raise ValueError("Password reset token has expired.")

    user = session.get(User, uid)
    if user is None or not user.is_active or user.deleted_at is not None:
        raise ValueError("Account not found or inactive.")

    pwd_sig = (user.password_hash or "")[-12:]
    msg = f"reset:{user.id}:{user.email}:{pwd_sig}:{exp}".encode("utf-8")
    expected = hmac.new(_get_jwt_secret(), msg, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, parts[2]):
        raise ValueError("Invalid or already-used password reset token.")
    return user


class StudentSignupPayload(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    display_name: str | None = Field(None, max_length=120)
    preferred_exam_code: str | None = Field(None, max_length=48)
    dpdp_consent: bool = Field(False)
    is_minor: bool = False
    guardian_consent: bool = False


class StudentLoginPayload(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


class GoogleAuthPayload(BaseModel):
    id_token: str = Field(..., min_length=10)
    dpdp_consent: bool = True
    is_minor: bool = False
    guardian_consent: bool = False


def register_student_email(session: Session, payload: StudentSignupPayload) -> User:
    if not payload.dpdp_consent:
        raise ValueError("Privacy consent (DPDP) is required to create an account.")
    if payload.is_minor and not payload.guardian_consent:
        raise ValueError("Parental/guardian consent confirmation is required for students under 18.")

    clean_email = payload.email.strip().lower()
    if "@" not in clean_email or "." not in clean_email.split("@")[-1]:
        raise ValueError("Please provide a valid email address.")

    existing = session.scalar(select(User).where(User.email == clean_email))
    if existing is not None:
        raise ValueError("An account with this email already exists. Please sign in.")

    now = datetime.now(timezone.utc)
    user = User(
        email=clean_email,
        password_hash=hash_password(payload.password),
        auth_provider="email",
        role="student",
        is_active=True,
    )
    session.add(user)
    session.flush()

    profile = StudentProfile(
        user_id=user.id,
        display_name=(payload.display_name or clean_email.split("@")[0])[:120],
        preferred_exam_code=payload.preferred_exam_code,
        dpdp_consent_at=now,
        is_minor=payload.is_minor,
        guardian_consent_at=now if (payload.is_minor and payload.guardian_consent) else None,
    )
    session.add(profile)
    session.add(
        AuditLog(
            actor_user_id=user.id,
            actor_role="student",
            action="student_signup",
            resource_type="user",
            resource_id=str(user.id),
            metadata_json=json.dumps({"auth_provider": "email", "is_minor": payload.is_minor}),
        )
    )
    session.commit()
    session.refresh(user)
    return user


def authenticate_student_email(session: Session, payload: StudentLoginPayload) -> User:
    clean_email = payload.email.strip().lower()
    user = session.scalar(select(User).where(User.email == clean_email))
    if user is None or not user.is_active or user.deleted_at is not None:
        raise ValueError("Invalid email or password.")
    if not verify_password(payload.password, user.password_hash):
        raise ValueError("Invalid email or password.")
    return user


def upsert_google_student(session: Session, google_claims: dict[str, Any], payload: GoogleAuthPayload) -> User:
    sub = str(google_claims["sub"])
    email = str(google_claims["email"]).strip().lower()
    name = str(google_claims.get("name") or email.split("@")[0])[:120]

    user = session.scalar(select(User).where((User.google_sub == sub) | (User.email == email)))
    now = datetime.now(timezone.utc)
    if user is None:
        if not payload.dpdp_consent:
            raise ValueError("Privacy consent (DPDP) is required for registration.")
        if payload.is_minor and not payload.guardian_consent:
            raise ValueError("Guardian consent is required for students under 18.")
        user = User(
            email=email,
            auth_provider="google",
            google_sub=sub,
            role="student",
            is_active=True,
        )
        session.add(user)
        session.flush()
        session.add(
            StudentProfile(
                user_id=user.id,
                display_name=name,
                dpdp_consent_at=now,
                is_minor=payload.is_minor,
                guardian_consent_at=now if (payload.is_minor and payload.guardian_consent) else None,
            )
        )
    else:
        if not user.is_active or user.deleted_at is not None:
            raise ValueError("This account was deactivated or deleted.")
        if not user.google_sub:
            user.google_sub = sub
    session.commit()
    session.refresh(user)
    return user


def delete_student_account(session: Session, user_id: int) -> None:
    """Anonymize PII and deactivate account cleanly in compliance with DPDP retention controls."""
    user = session.get(User, user_id)
    if user is None:
        raise ValueError("User not found.")
    now = datetime.now(timezone.utc)
    user.email = f"deleted-{user.id}-{int(now.timestamp())}@deleted.examrankpredictor.in"
    user.password_hash = None
    user.google_sub = None
    user.is_active = False
    user.deleted_at = now

    profile = session.get(StudentProfile, user.id)
    if profile is not None:
        profile.display_name = "Deleted User"
        profile.target_rank = None
        profile.target_college_id = None

    # Expire any open subscriptions locally so no future access or active constraint remains
    subs = session.scalars(select(Subscription).where(Subscription.user_id == user.id)).all()
    for sub in subs:
        if sub.status in {"active", "created", "past_due", "cancelled"}:
            sub.status = "expired"
            sub.cancelled_at = now
            sub.current_period_end = now

    session.add(
        AuditLog(
            actor_user_id=user.id,
            actor_role="student",
            action="account_deleted",
            resource_type="user",
            resource_id=str(user.id),
            metadata_json=json.dumps({"deleted_at": now.isoformat()}),
        )
    )
    session.commit()


def _resolve_user_from_request(
    request: Request,
    authorization: str | None = Header(default=None),
    ts_student_session: str | None = Cookie(default=None),
) -> dict[str, Any] | None:
    token = ""
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    elif ts_student_session:
        token = ts_student_session.strip()
    if not token:
        return None
    claims = decode_student_jwt(token)
    if not claims or not claims.get("sub"):
        return None
    with get_db_session() as session:
        user = session.get(User, int(claims["sub"]))
        if user is None or not user.is_active or user.deleted_at is not None:
            return None
        return {
            "id": user.id,
            "email": user.email,
            "role": user.role,
            "auth_provider": user.auth_provider,
        }


def get_optional_student(
    request: Request,
    authorization: str | None = Header(default=None),
    ts_student_session: str | None = Cookie(default=None),
) -> dict[str, Any] | None:
    return _resolve_user_from_request(request, authorization, ts_student_session)


def require_student(
    student: dict[str, Any] | None = Depends(get_optional_student),
) -> dict[str, Any]:
    if student is None:
        raise HTTPException(
            status_code=401,
            detail="Student sign-in required. Sign in with Email or Google to continue.",
        )
    return student


_RATE_LOCK = threading.Lock()
_RATE_BUCKETS: dict[str, list[float]] = {}


def check_rate_limit(key: str, *, max_requests: int = 30, window_seconds: int = 300) -> None:
    """Sliding-window rate limiter to protect auth & demo endpoints from brute-force/spam."""
    now = time.monotonic()
    cutoff = now - window_seconds
    with _RATE_LOCK:
        hits = [t for t in _RATE_BUCKETS.get(key, []) if t >= cutoff]
        if len(hits) >= max_requests:
            raise HTTPException(
                status_code=429,
                detail="Too many requests. Please wait a few minutes and try again.",
            )
        hits.append(now)
        _RATE_BUCKETS[key] = hits
