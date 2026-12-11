"""Admin passcode verification and signed HttpOnly session helpers."""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import time

from fastapi import HTTPException, Request

SESSION_COOKIE_NAME = "rp_admin_session"
SESSION_TTL_SECONDS = 60 * 60 * 24  # 24 hours


def get_admin_key() -> str:
    return os.environ.get("RANK_PREDICTOR_ADMIN_KEY", "").strip()


def _get_signing_key(admin_key: str) -> bytes:
    explicit_secret = os.environ.get("RANK_PREDICTOR_SESSION_SECRET", "").strip()
    if explicit_secret:
        return explicit_secret.encode("utf-8")
    return hmac.new(
        b"rank-predictor-admin-session-v1",
        admin_key.encode("utf-8"),
        hashlib.sha256,
    ).digest()


def verify_admin_key(candidate: str) -> bool:
    expected = get_admin_key()
    if not expected or not candidate:
        return False
    return hmac.compare_digest(candidate.encode("utf-8"), expected.encode("utf-8"))


def create_session_token(ttl_seconds: int = SESSION_TTL_SECONDS) -> str:
    admin_key = get_admin_key()
    if not admin_key:
        raise RuntimeError("RANK_PREDICTOR_ADMIN_KEY is not configured.")
    expires_at = int(time.time()) + ttl_seconds
    nonce = secrets.token_hex(8)
    payload = f"{expires_at}.{nonce}"
    sig = hmac.new(_get_signing_key(admin_key), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{payload}.{sig}"


def verify_session_token(token: str) -> bool:
    admin_key = get_admin_key()
    if not admin_key or not token:
        return False
    parts = token.split(".")
    if len(parts) != 3:
        return False
    exp_str, nonce, sig = parts
    try:
        expires_at = int(exp_str)
    except ValueError:
        return False
    if expires_at < int(time.time()):
        return False
    payload = f"{exp_str}.{nonce}"
    expected_sig = hmac.new(
        _get_signing_key(admin_key),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(sig, expected_sig)


def is_request_admin(request: Request) -> bool:
    if not get_admin_key():
        return False

    header_key = request.headers.get("x-admin-key", "").strip()
    if header_key and verify_admin_key(header_key):
        return True

    auth_header = request.headers.get("authorization", "").strip()
    if auth_header.lower().startswith("bearer "):
        bearer = auth_header[7:].strip()
        if verify_admin_key(bearer) or verify_session_token(bearer):
            return True

    cookie_token = request.cookies.get(SESSION_COOKIE_NAME, "").strip()
    if cookie_token and verify_session_token(cookie_token):
        return True

    return False


def require_admin(request: Request) -> None:
    if not get_admin_key():
        raise HTTPException(
            status_code=503,
            detail="Admin access is locked because RANK_PREDICTOR_ADMIN_KEY is not configured on the server.",
        )
    if not is_request_admin(request):
        raise HTTPException(
            status_code=401,
            detail="Admin authentication required. Sign in at Exam Manager (/admin) to edit or train exams.",
        )
