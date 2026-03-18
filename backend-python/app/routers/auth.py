"""
app/routers/auth.py
─────────────────────────────────────────────────────────────────
Authentication endpoints:
  POST /api/v1/auth/login     → login
  POST /api/v1/auth/signup    → create org + admin user
  POST /api/v1/auth/validate  → validate access token
  POST /api/v1/auth/refresh   → get new token pair
  POST /api/v1/auth/logout    → logout (client-side token discard)
─────────────────────────────────────────────────────────────────
"""

import json
from fastapi import APIRouter, HTTPException, status, Depends
from passlib.context import CryptContext

from app.schemas import (
    LoginRequest, SignupRequest, RefreshRequest, TokenValidateRequest,
    AuthResponse, TokenPair, MessageResponse, UserOut, OrgOut,
)
from app.services import catalyst_db as db
from app.services.jwt_service import (
    create_access_token, create_refresh_token, decode_refresh_token, decode_access_token,
)
from app.middleware.auth import require_auth

router = APIRouter(prefix="/auth", tags=["Authentication"])
pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")


# ── POST /auth/login ──────────────────────────────────────────────

@router.post("/login", response_model=AuthResponse)
async def login(body: LoginRequest):
    # Find user by email (case-insensitive)
    all_users = await db.get_all_rows("Users")
    user_row = next(
        (u for u in all_users if u.get("Email", "").lower() == body.email.lower()),
        None,
    )

    if not user_row:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail={"message": "Invalid credentials"})

    # Verify password
    if not pwd_ctx.verify(body.password, user_row.get("PasswordHash", "")):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail={"message": "Invalid credentials"})

    # Check account active
    is_active = user_row.get("IsActive", True) in (True, "true", "True", 1)
    if not is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail={"message": "Account is inactive"})

    # Fetch org and role
    org_row  = await db.get_row("Organizations", str(user_row["OrgID"]))
    role_row = await db.get_row("Roles", str(user_row["RoleID"]))
    if not org_row:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail={"message": "Organisation not found"})

    user = db.sanitize_user(user_row)
    org  = db.sanitize_org(org_row)
    role = role_row.get("Name", "user").lower() if role_row else "user"

    access  = create_access_token(user["id"], org["id"], role)
    refresh = create_refresh_token(user["id"], org["id"], role)

    await db.write_audit(user["id"], org["id"], "LOGIN", f"{user['name']} signed in")

    return AuthResponse(
        token=access,
        refreshToken=refresh,
        user=UserOut(**user),
        org=OrgOut(**org),
        role=role,
    )


# ── POST /auth/signup ─────────────────────────────────────────────

@router.post("/signup", status_code=status.HTTP_201_CREATED, response_model=AuthResponse)
async def signup(body: SignupRequest):
    # Duplicate email check across all existing users
    all_users = await db.get_all_rows("Users")
    if any(u.get("Email", "").lower() == body.email.lower() for u in all_users):
        raise HTTPException(status.HTTP_409_CONFLICT, detail={"message": "Email already registered"})

    # Create Organisation
    org_row = await db.insert_row("Organizations", {
        "Name":     body.org_name,
        "Plan":     "free",
        "IsActive": True,
    })
    org_id = str(org_row["ROWID"])

    # Seed three roles for the new org
    role_permissions = {
        "admin":   ["create_user", "update_user", "delete_user", "view_users", "manage_org", "view_audit", "update_own"],
        "manager": ["view_users", "update_user", "update_own"],
        "user":    ["update_own"],
    }

    admin_role_row = None
    for role_name, perms in role_permissions.items():
        row = await db.insert_row("Roles", {
            "Name":        role_name,
            "OrgID":       org_id,
            "Permissions": json.dumps(perms),
        })
        if role_name == "admin":
            admin_role_row = row

    role_id = str(admin_role_row["ROWID"])

    # Create admin user
    hashed_pw = pwd_ctx.hash(body.password)
    user_row  = await db.insert_row("Users", {
        "Name":         body.name,
        "Email":        body.email.lower(),
        "PasswordHash": hashed_pw,
        "OrgID":        org_id,
        "RoleID":       role_id,
        "IsActive":     True,
    })

    user = db.sanitize_user(user_row)
    org  = db.sanitize_org(org_row)

    access  = create_access_token(user["id"], org["id"], "admin")
    refresh = create_refresh_token(user["id"], org["id"], "admin")

    await db.write_audit(user["id"], org["id"], "CREATE", f"Org '{body.org_name}' created by {body.name}")

    return AuthResponse(
        token=access,
        refreshToken=refresh,
        user=UserOut(**user),
        org=OrgOut(**org),
        role="admin",
    )


# ── POST /auth/validate ───────────────────────────────────────────

@router.post("/validate")
async def validate_token(body: TokenValidateRequest):
    payload = decode_access_token(body.token)

    user_row = await db.get_row("Users", payload["sub"])
    if not user_row:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail={"message": "User not found"})

    is_active = user_row.get("IsActive", True) in (True, "true", "True", 1)
    if not is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail={"message": "Account inactive"})

    org_row  = await db.get_row("Organizations", str(user_row["OrgID"]))
    role_row = await db.get_row("Roles", str(user_row["RoleID"]))

    return {
        "user": db.sanitize_user(user_row),
        "org":  db.sanitize_org(org_row) if org_row else {},
        "role": role_row.get("Name", "user").lower() if role_row else "user",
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
    # JWT is stateless — the client discards the token.
    # For server-side revocation, add token to an AuditLogs or Blocklist table here.
    return MessageResponse(message="Logged out successfully")