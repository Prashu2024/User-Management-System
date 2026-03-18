"""
app/middleware/auth.py
─────────────────────────────────────────────────────────────────
FastAPI dependency functions for authentication, multi-tenant
isolation, and role-based access control (RBAC).

Usage in route handlers:
    @router.get("/users")
    async def list_users(
        token_data: dict = Depends(require_auth),
    ): ...

    @router.post("/users")
    async def create_user(
        token_data: dict = Depends(require_permission("create_user")),
    ): ...
─────────────────────────────────────────────────────────────────
"""

from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import Optional
from app.services.jwt_service import decode_access_token


# ── RBAC permission matrix ────────────────────────────────────────

PERMISSIONS: dict[str, list[str]] = {
    "admin": [
        "create_user", "update_user", "delete_user",
        "view_users", "manage_org", "view_audit", "update_own",
    ],
    "manager": ["view_users", "update_user", "update_own"],
    "user":    ["update_own"],
}

bearer_scheme = HTTPBearer(auto_error=False)


# ── Core auth dependency ──────────────────────────────────────────

async def require_auth(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    x_organization_id: Optional[str] = Header(None, alias="X-Organization-Id"),
) -> dict:
    """
    Extracts and verifies the Bearer JWT.
    Also enforces multi-tenant isolation: the X-Organization-Id header
    must match the org_id embedded in the token.

    Returns the decoded token payload dict:
        { "sub": user_id, "org_id": ..., "role": ... }
    """
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"message": "Authorization header missing"},
            headers={"WWW-Authenticate": "Bearer"},
        )

    token_data = decode_access_token(credentials.credentials)

    # ── Multi-tenant isolation ────────────────────────────────────
    if x_organization_id and str(x_organization_id) != str(token_data.get("org_id")):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"message": "Organization mismatch — cross-tenant access denied"},
        )

    return token_data


# ── RBAC permission dependency factory ───────────────────────────

def require_permission(permission: str):
    """
    Returns a FastAPI dependency that first runs require_auth,
    then checks that the caller's role has the given permission.

    Usage:
        Depends(require_permission("delete_user"))
    """
    async def _check(
        token_data: dict = Depends(require_auth),
    ) -> dict:
        role = token_data.get("role", "user")
        allowed = PERMISSIONS.get(role, [])
        if permission not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "message": f"Permission denied: '{permission}' requires a higher role (you are '{role}')"
                },
            )
        return token_data
    return _check


# ── Role check dependency factory ─────────────────────────────────

def require_role(*roles: str):
    """
    Returns a dependency that checks the caller's role is one of
    the given roles.

    Usage:
        Depends(require_role("admin"))
        Depends(require_role("admin", "manager"))
    """
    async def _check(
        token_data: dict = Depends(require_auth),
    ) -> dict:
        role = token_data.get("role", "user")
        if role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={"message": f"Role '{role}' is not allowed. Required: {list(roles)}"},
            )
        return token_data
    return _check