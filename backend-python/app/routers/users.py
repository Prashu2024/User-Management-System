"""
app/routers/users.py
─────────────────────────────────────────────────────────────────
User management endpoints (all require JWT auth):

  GET    /api/v1/users              → list users (paginated, filtered)
  GET    /api/v1/users/{user_id}    → get single user
  POST   /api/v1/users              → create user  [admin only]
  PUT    /api/v1/users/{user_id}    → update user  [admin / manager]
  DELETE /api/v1/users/{user_id}    → delete user  [admin only]

Multi-tenant: every endpoint filters by the org_id from the JWT.
─────────────────────────────────────────────────────────────────
"""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from passlib.context import CryptContext

from app.schemas import (
    CreateUserRequest, UpdateUserRequest,
    UserListResponse, UserResponse, MessageResponse, UserOut,
)
from app.services import catalyst_db as db
from app.middleware.auth import require_auth, require_permission

router  = APIRouter(prefix="/users", tags=["Users"])
pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")


# ── GET /users  (list, paginated) ─────────────────────────────────

@router.get("", response_model=UserListResponse)
async def list_users(
    page:   int = Query(1,  ge=1),
    limit:  int = Query(10, ge=1, le=100),
    search: str = Query(""),
    role:   str = Query(""),
    token_data: dict = Depends(require_permission("view_users")),
):
    org_id = token_data["org_id"]

    all_rows = await db.get_all_rows("Users")

    # ── Multi-tenant filter ───────────────────────────────────────
    rows = [r for r in all_rows if str(r.get("OrgID", "")) == str(org_id)]

    # ── Search filter ─────────────────────────────────────────────
    if search:
        q = search.lower()
        rows = [
            r for r in rows
            if q in r.get("Name", "").lower() or q in r.get("Email", "").lower()
        ]

    # ── Role filter ───────────────────────────────────────────────
    if role:
        rows = [r for r in rows if str(r.get("RoleID", "")) == str(role)]

    total = len(rows)
    start = (page - 1) * limit
    paged = rows[start: start + limit]

    return UserListResponse(
        users=[UserOut(**db.sanitize_user(r)) for r in paged],
        total=total,
        page=page,
        limit=limit,
    )


# ── GET /users/{user_id}  (single) ───────────────────────────────

@router.get("/{user_id}", response_model=UserResponse)
async def get_user(
    user_id: str,
    token_data: dict = Depends(require_permission("view_users")),
):
    org_id = token_data["org_id"]
    row = await db.get_row("Users", user_id)

    if not row or str(row.get("OrgID", "")) != str(org_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"message": "User not found"})

    return UserResponse(user=UserOut(**db.sanitize_user(row)))


# ── POST /users  (create) ─────────────────────────────────────────

@router.post("", status_code=status.HTTP_201_CREATED, response_model=UserResponse)
async def create_user(
    body: CreateUserRequest,
    token_data: dict = Depends(require_permission("create_user")),
):
    org_id = token_data["org_id"]

    # Duplicate email check within org
    all_rows = await db.get_all_rows("Users")
    if any(
        r.get("Email", "").lower() == body.email.lower()
        and str(r.get("OrgID", "")) == str(org_id)
        for r in all_rows
    ):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            detail={"message": "Email already exists in this organisation"},
        )

    hashed_pw = pwd_ctx.hash(body.password)
    new_row   = await db.insert_row("Users", {
        "Name":         body.name.strip(),
        "Email":        body.email.lower().strip(),
        "PasswordHash": hashed_pw,
        "Phone":        body.phone or "",
        "OrgID":        org_id,
        "RoleID":       body.role_id,
        "IsActive":     True,
    })

    await db.write_audit(
        token_data["sub"], org_id,
        "CREATE", f"User '{body.name}' created by {token_data['sub']}",
    )

    return UserResponse(user=UserOut(**db.sanitize_user(new_row)))


# ── PUT /users/{user_id}  (update) ───────────────────────────────

@router.put("/{user_id}", response_model=MessageResponse)
async def update_user(
    user_id: str,
    body: UpdateUserRequest,
    token_data: dict = Depends(require_permission("update_user")),
):
    org_id = token_data["org_id"]
    caller_role = token_data.get("role", "user")
    caller_id   = token_data["sub"]

    row = await db.get_row("Users", user_id)
    if not row or str(row.get("OrgID", "")) != str(org_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"message": "User not found"})

    # Regular users can only update themselves
    if caller_role == "user" and str(user_id) != str(caller_id):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            detail={"message": "You can only update your own profile"},
        )

    updates: dict = {}
    if body.name       is not None: updates["Name"]     = body.name.strip()
    if body.email      is not None: updates["Email"]    = body.email.lower().strip()
    if body.phone      is not None: updates["Phone"]    = body.phone

    # Only admin can change role or active status
    if caller_role == "admin":
        if body.role_id   is not None: updates["RoleID"]   = body.role_id
        if body.is_active is not None: updates["IsActive"] = body.is_active

    # Password change — require current password for self-updates
    if body.password:
        if body.current_password:
            if not pwd_ctx.verify(body.current_password, row.get("PasswordHash", "")):
                raise HTTPException(
                    status.HTTP_400_BAD_REQUEST,
                    detail={"message": "Current password is incorrect"},
                )
        updates["PasswordHash"] = pwd_ctx.hash(body.password)

    if updates:
        await db.update_row("Users", user_id, updates)
        await db.write_audit(caller_id, org_id, "UPDATE", f"User {user_id} updated by {caller_id}")

    return MessageResponse(message="User updated successfully")


# ── DELETE /users/{user_id}  (delete) ────────────────────────────

@router.delete("/{user_id}", response_model=MessageResponse)
async def delete_user(
    user_id: str,
    token_data: dict = Depends(require_permission("delete_user")),
):
    org_id    = token_data["org_id"]
    caller_id = token_data["sub"]

    # Prevent self-deletion
    if str(user_id) == str(caller_id):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail={"message": "You cannot delete your own account"},
        )

    row = await db.get_row("Users", user_id)
    if not row or str(row.get("OrgID", "")) != str(org_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"message": "User not found"})

    await db.delete_row("Users", user_id)
    await db.write_audit(
        caller_id, org_id,
        "DELETE", f"User '{row.get('Name')}' ({user_id}) deleted by {caller_id}",
    )

    return MessageResponse(message="User deleted successfully")