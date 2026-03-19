"""
app/routers/users.py  —  User CRUD
GET    /api/v1/users              → list (paginated, filtered, org-scoped)
GET    /api/v1/users/{user_id}    → single user
POST   /api/v1/users              → create  [admin]
PUT    /api/v1/users/{user_id}    → update  [admin / manager / self]
DELETE /api/v1/users/{user_id}    → delete  [admin]
"""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from passlib.context import CryptContext

from app.schemas import (
    CreateUserRequest, UpdateUserRequest,
    UserListResponse, UserResponse, MessageResponse, UserOut,
)
from app.services import catalyst_db as db
from app.middleware.auth import require_permission

router  = APIRouter(prefix="/users", tags=["Users"])
pwd_ctx = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")


@router.get("", response_model=UserListResponse)
async def list_users(
    page:   int = Query(1,   ge=1),
    limit:  int = Query(10,  ge=1, le=100),
    search: str = Query(""),
    role:   str = Query(""),
    token_data: dict = Depends(require_permission("view_users")),
):
    org_id   = token_data["org_id"]
    all_rows = await db.get_all_rows("Users")

    rows = [r for r in all_rows if str(r.get("OrgID", "")) == str(org_id)]

    if search:
        q = search.lower()
        rows = [r for r in rows
                if q in r.get("Name", "").lower()
                or q in r.get("Email", "").lower()]

    if role:
        rows = [r for r in rows if str(r.get("RoleID", "")) == str(role)]

    total = len(rows)
    start = (page - 1) * limit
    paged = rows[start: start + limit]

    return UserListResponse(
        users=[UserOut(**db.sanitize_user(r)) for r in paged],
        total=total, page=page, limit=limit,
    )


@router.get("/{user_id}", response_model=UserResponse)
async def get_user(
    user_id: str,
    token_data: dict = Depends(require_permission("view_users")),
):
    org_id = token_data["org_id"]
    row    = await db.get_row("Users", user_id)

    if not row or str(row.get("OrgID", "")) != str(org_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND,
                            detail={"message": "User not found"})
    return UserResponse(user=UserOut(**db.sanitize_user(row)))


@router.post("", status_code=status.HTTP_201_CREATED, response_model=UserResponse)
async def create_user(
    body: CreateUserRequest,
    token_data: dict = Depends(require_permission("create_user")),
):
    org_id   = token_data["org_id"]
    all_rows = await db.get_all_rows("Users")

    if any(r.get("Email", "").lower() == body.email.lower()
           and str(r.get("OrgID", "")) == str(org_id)
           for r in all_rows):
        raise HTTPException(status.HTTP_409_CONFLICT,
                            detail={"message": "Email already exists in this organisation"})

    new_row = await db.insert_row("Users", {
        "Name":         body.name.strip(),
        "Email":        body.email.lower().strip(),
        "PasswordHash": pwd_ctx.hash(body.password),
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


@router.put("/{user_id}", response_model=MessageResponse)
async def update_user(
    user_id: str,
    body: UpdateUserRequest,
    token_data: dict = Depends(require_permission("update_user")),
):
    org_id      = token_data["org_id"]
    caller_role = token_data.get("role", "user")
    caller_id   = token_data["sub"]

    row = await db.get_row("Users", user_id)
    if not row or str(row.get("OrgID", "")) != str(org_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND,
                            detail={"message": "User not found"})

    if caller_role == "user" and str(user_id) != str(caller_id):
        raise HTTPException(status.HTTP_403_FORBIDDEN,
                            detail={"message": "You can only update your own profile"})

    updates: dict = {}
    if body.name  is not None: updates["Name"]  = body.name.strip()
    if body.email is not None: updates["Email"] = body.email.lower().strip()
    if body.phone is not None: updates["Phone"] = body.phone

    if caller_role == "admin":
        if body.role_id   is not None: updates["RoleID"]   = body.role_id
        if body.is_active is not None: updates["IsActive"] = body.is_active

    if body.password:
        if body.current_password:
            if not pwd_ctx.verify(body.current_password, row.get("PasswordHash", "")):
                raise HTTPException(status.HTTP_400_BAD_REQUEST,
                                    detail={"message": "Current password is incorrect"})
        updates["PasswordHash"] = pwd_ctx.hash(body.password)

    if updates:
        await db.update_row("Users", user_id, updates)
        await db.write_audit(caller_id, org_id, "UPDATE",
                             f"User {user_id} updated by {caller_id}")

    return MessageResponse(message="User updated successfully")


@router.delete("/{user_id}", response_model=MessageResponse)
async def delete_user(
    user_id: str,
    token_data: dict = Depends(require_permission("delete_user")),
):
    org_id    = token_data["org_id"]
    caller_id = token_data["sub"]

    if str(user_id) == str(caller_id):
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            detail={"message": "You cannot delete your own account"})

    row = await db.get_row("Users", user_id)
    if not row or str(row.get("OrgID", "")) != str(org_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND,
                            detail={"message": "User not found"})

    await db.delete_row("Users", user_id)
    await db.write_audit(
        caller_id, org_id, "DELETE",
        f"User '{row.get('Name')}' ({user_id}) deleted by {caller_id}",
    )
    return MessageResponse(message="User deleted successfully")
