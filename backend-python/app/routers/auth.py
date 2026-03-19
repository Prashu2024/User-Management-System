"""
app/routers/auth.py
─────────────────────────────────────────────────────────────────
Authentication endpoints:
  POST /api/v1/auth/login
  POST /api/v1/auth/signup
  POST /api/v1/auth/validate
  POST /api/v1/auth/refresh
  POST /api/v1/auth/logout
─────────────────────────────────────────────────────────────────
"""

import json
import logging

import httpx
from fastapi import APIRouter, HTTPException, status, Depends
from passlib.context import CryptContext

from app.schemas import (
    LoginRequest, SignupRequest, RefreshRequest, TokenValidateRequest,
    AuthResponse, TokenPair, MessageResponse, UserOut, OrgOut,
)
from app.services import catalyst_db as db
from app.services.jwt_service import (
    create_access_token, create_refresh_token,
    decode_refresh_token, decode_access_token,
)
from app.middleware.auth import require_auth

router  = APIRouter(prefix="/auth", tags=["Authentication"])
pwd_ctx = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")
logger = logging.getLogger(__name__)


# ── POST /auth/login ──────────────────────────────────────────────

@router.post("/login", response_model=AuthResponse)
async def login(body: LoginRequest):
    all_users = await db.get_all_users()

    user_row = next(
        (u for u in all_users if u.get("Email", "").lower() == body.email.lower()),
        None,
    )
    if not user_row:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED,
                            detail={"message": "Invalid credentials"})

    if not pwd_ctx.verify(body.password, user_row.get("PasswordHash", "")):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED,
                            detail={"message": "Invalid credentials"})

    is_active = user_row.get("IsActive", True) in (True, "true", "True", 1)
    if not is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN,
                            detail={"message": "Account is inactive"})

    org_row  = await db.get_row("Organizations", str(user_row["OrgID"]))
    role_row = await db.get_row("Roles", str(user_row["RoleID"]))

    if not org_row:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR,
                            detail={"message": "Organisation not found"})

    user = db.sanitize_user(user_row)
    org  = db.sanitize_org(org_row)
    role = (role_row.get("Name", "user") if role_row else "user").lower()

    access  = create_access_token(user["id"], org["id"], role)
    refresh = create_refresh_token(user["id"], org["id"], role)

    await db.write_audit(user["id"], org["id"], "LOGIN", f"{user['name']} signed in")

    return AuthResponse(
        token=access, refreshToken=refresh,
        user=UserOut(**user), org=OrgOut(**org), role=role,
    )


# ── POST /auth/signup ─────────────────────────────────────────────

@router.post("/signup", status_code=status.HTTP_201_CREATED, response_model=AuthResponse)
async def signup(body: SignupRequest):
    # ── 1. Duplicate email check ──────────────────────────────────
    all_users = await db.get_all_users()
    if any(u.get("Email", "").lower() == body.email.lower() for u in all_users):
        raise HTTPException(status.HTTP_409_CONFLICT,
                            detail={"message": "Email already registered"})

    # ── 2. Create Organisation ────────────────────────────
    try:
        org_row = await db.insert_row("Organizations", {
            "Name": body.org_name,
            "Plan": "free",
            "IsActive": True,
        })
    except Exception as e:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR,
                            detail={"message": f"Organization creation failed: {str(e)}"})

    # Get ROWID from created organization
    org_id = str(org_row.get("ROWID") or org_row.get("rowid") or "")
    if not org_id:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR,
                            detail={"message": "Failed to create organisation — no ROWID returned"})

    # ── 3. Seed roles for the new org ─────────────────────────────
    try:
        role_permissions = {
            "admin":   ["create_user", "update_user", "delete_user",
                        "view_users", "manage_org", "view_audit", "update_own"],
            "manager": ["view_users", "update_user", "update_own"],
            "user":    ["update_own"],
        }

        admin_role_id = None
        for role_name, perms in role_permissions.items():
            try:
                row = await db.insert_row("Roles", {
                    "Name": role_name,
                    "OrgID": org_id,
                    "Permissions": json.dumps(perms),
                })
            except httpx.HTTPStatusError as exc:
                response = exc.response
                payload = {}
                try:
                    payload = response.json()
                except ValueError:
                    pass

                message = payload.get("data", {}).get("message", "")
                is_duplicate_org = (
                    response.status_code == status.HTTP_409_CONFLICT
                    and "Duplicate value for OrgID" in message
                )
                if role_name != "admin" and is_duplicate_org:
                    logger.warning(
                        "Skipping seed role '%s' for org %s because Roles.OrgID is unique in Catalyst",
                        role_name,
                        org_id,
                    )
                    continue
                raise

            if role_name == "admin":
                admin_role_id = str(row.get("ROWID") or row.get("rowid") or "")

        if not admin_role_id:
            raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR,
                                detail={"message": "Failed to create admin role — no ROWID returned"})

    except Exception as e:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR,
                            detail={"message": f"Role creation failed: {str(e)}"})

    # ── 4. Create first admin user ────────────────────────────────
    try:
        user_row = await db.insert_row("Users", {
            "Name": body.name,
            "Email": body.email.lower(),
            "PasswordHash": pwd_ctx.hash(body.password),
            "OrgID": org_id,
            "RoleID": admin_role_id,
            "IsActive": True,
        })
    except Exception as e:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR,
                            detail={"message": f"User creation failed: {str(e)}"})

    user = db.sanitize_user(user_row)
    org = db.sanitize_org(org_row)

    access  = create_access_token(user["id"], org["id"], "admin")
    refresh = create_refresh_token(user["id"], org["id"], "admin")

    await db.write_audit(
        user["id"], org["id"], "CREATE",
        f"Org '{body.org_name}' created by {body.name}",
    )

    return AuthResponse(
        token=access, refreshToken=refresh,
        user=UserOut(**user), org=OrgOut(**org), role="admin",
    )


# ── POST /auth/validate ───────────────────────────────────────────

@router.post("/validate")
async def validate_token(body: TokenValidateRequest):
    payload  = decode_access_token(body.token)
    user_row = await db.get_row("Users", payload["sub"])

    if not user_row:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED,
                            detail={"message": "User not found"})

    is_active = user_row.get("IsActive", True) in (True, "true", "True", 1)
    if not is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED,
                            detail={"message": "Account inactive"})

    org_row  = await db.get_row("Organizations", str(user_row["OrgID"]))
    role_row = await db.get_row("Roles",         str(user_row["RoleID"]))

    return {
        "user": db.sanitize_user(user_row),
        "org":  db.sanitize_org(org_row) if org_row else {},
        "role": (role_row.get("Name", "user") if role_row else "user").lower(),
    }


# ── POST /auth/refresh ────────────────────────────────────────────

@router.post("/refresh", response_model=TokenPair)
async def refresh_tokens(body: RefreshRequest):
    payload = decode_refresh_token(body.refresh_token)
    access  = create_access_token(payload["sub"], payload["org_id"], payload["role"])
    refresh = create_refresh_token(payload["sub"], payload["org_id"], payload["role"])
    return TokenPair(token=access, refreshToken=refresh)


# ── POST /auth/logout ─────────────────────────────────────────────

@router.post("/logout", response_model=MessageResponse)
async def logout(_: dict = Depends(require_auth)):
    return MessageResponse(message="Logged out successfully")
