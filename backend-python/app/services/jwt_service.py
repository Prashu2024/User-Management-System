"""
app/services/jwt_service.py
─────────────────────────────────────────────────────────────────
JWT creation and verification using python-jose.

Tokens carry:  { sub: user_id, org_id, role, exp }
─────────────────────────────────────────────────────────────────
"""

from datetime import datetime, timedelta, timezone
from typing import Optional
from jose import JWTError, jwt, ExpiredSignatureError
from fastapi import HTTPException, status
from app.config import get_settings


def _settings():
    return get_settings()


def create_access_token(user_id: str, org_id: str, role: str) -> str:
    s = _settings()
    expire = datetime.now(timezone.utc) + timedelta(minutes=s.jwt_expires_minutes)
    payload = {
        "sub":    user_id,
        "org_id": org_id,
        "role":   role,
        "exp":    expire,
        "type":   "access",
    }
    return jwt.encode(payload, s.jwt_secret, algorithm=s.jwt_algorithm)


def create_refresh_token(user_id: str, org_id: str, role: str) -> str:
    s = _settings()
    expire = datetime.now(timezone.utc) + timedelta(days=s.jwt_refresh_expires_days)
    payload = {
        "sub":    user_id,
        "org_id": org_id,
        "role":   role,
        "exp":    expire,
        "type":   "refresh",
    }
    return jwt.encode(payload, s.jwt_refresh_secret, algorithm=s.jwt_algorithm)


def decode_access_token(token: str) -> dict:
    """Decode and verify an access token. Raises HTTPException on failure."""
    s = _settings()
    try:
        payload = jwt.decode(token, s.jwt_secret, algorithms=[s.jwt_algorithm])
        return payload
    except ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"message": "Token expired", "code": "TOKEN_EXPIRED"},
        )
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"message": "Invalid token"},
        )


def decode_refresh_token(token: str) -> dict:
    """Decode and verify a refresh token."""
    s = _settings()
    try:
        payload = jwt.decode(token, s.jwt_refresh_secret, algorithms=[s.jwt_algorithm])
        if payload.get("type") != "refresh":
            raise JWTError("not a refresh token")
        return payload
    except ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"message": "Refresh token expired"},
        )
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"message": "Invalid refresh token"},
        )