"""
app/schemas.py
─────────────────────────────────────────────────────────────────
Pydantic v2 models for request bodies, response shapes, and
internal data transfer objects.  FastAPI uses these for:
  • Automatic JSON parsing + validation on every request
  • Auto-generated OpenAPI / Swagger docs
  • Response serialisation (exclude sensitive fields like password)
─────────────────────────────────────────────────────────────────
"""

from __future__ import annotations
from pydantic import BaseModel, EmailStr, Field, field_validator
from typing import Optional
from datetime import datetime
import re


# ── Helpers ───────────────────────────────────────────────────────

def strong_password(v: str) -> str:
    if len(v) < 8:
        raise ValueError("Password must be at least 8 characters")
    if not re.search(r"[A-Z]", v):
        raise ValueError("Password must contain an uppercase letter")
    if not re.search(r"[0-9]", v):
        raise ValueError("Password must contain a number")
    return v


# ── Auth schemas ──────────────────────────────────────────────────

class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)


class SignupRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: str
    org_name: str = Field(..., min_length=2, max_length=100, alias="orgName")

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        return strong_password(v)

    model_config = {"populate_by_name": True}


class RefreshRequest(BaseModel):
    refresh_token: str = Field(..., alias="refreshToken")
    model_config = {"populate_by_name": True}


class TokenValidateRequest(BaseModel):
    token: str


# ── Token response ────────────────────────────────────────────────

class UserOut(BaseModel):
    id: str
    name: str
    email: str
    phone: Optional[str] = None
    role_id: str = Field(alias="roleId")
    org_id: str = Field(alias="orgId")
    is_active: bool = Field(alias="isActive")
    created_at: Optional[str] = Field(None, alias="createdAt")

    model_config = {"populate_by_name": True}


class OrgOut(BaseModel):
    id: str
    name: str
    plan: str = "free"


class AuthResponse(BaseModel):
    token: str
    refresh_token: str = Field(alias="refreshToken")
    user: UserOut
    org: OrgOut
    role: str

    model_config = {"populate_by_name": True}


class TokenPair(BaseModel):
    token: str
    refresh_token: str = Field(alias="refreshToken")
    model_config = {"populate_by_name": True}


# ── User CRUD schemas ─────────────────────────────────────────────

class CreateUserRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: str
    role_id: str = Field(..., alias="roleId")
    phone: Optional[str] = Field(None, max_length=30)

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        return strong_password(v)

    model_config = {"populate_by_name": True}


class UpdateUserRequest(BaseModel):
    id: str
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    email: Optional[EmailStr] = None
    phone: Optional[str] = Field(None, max_length=30)
    role_id: Optional[str] = Field(None, alias="roleId")
    is_active: Optional[bool] = Field(None, alias="isActive")
    password: Optional[str] = None
    current_password: Optional[str] = Field(None, alias="currentPassword")

    @field_validator("password")
    @classmethod
    def validate_new_password(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            return strong_password(v)
        return v

    model_config = {"populate_by_name": True}


class DeleteUserRequest(BaseModel):
    id: str


class UserListResponse(BaseModel):
    users: list[UserOut]
    total: int
    page: int
    limit: int


class UserResponse(BaseModel):
    user: UserOut


# ── Org / Role schemas ────────────────────────────────────────────

class RoleOut(BaseModel):
    id: str
    name: str
    permissions: list[str] = []


class RoleListResponse(BaseModel):
    roles: list[RoleOut]


class CreateRoleRequest(BaseModel):
    resource: str = "roles"
    name: str = Field(..., min_length=2, max_length=50)
    permissions: list[str] = []


class OrgStatsResponse(BaseModel):
    total_users: int = Field(alias="totalUsers")
    active_users: int = Field(alias="activeUsers")
    total_roles: int = Field(alias="totalRoles")
    audit_count: int = Field(alias="auditCount")
    role_breakdown: list[dict] = Field(alias="roleBreakdown")
    user_growth: int = Field(alias="userGrowth")

    model_config = {"populate_by_name": True}


class AuditLogOut(BaseModel):
    id: str
    user_id: str = Field(alias="userId")
    action: str
    description: Optional[str] = None
    created_at: str = Field(alias="createdAt")

    model_config = {"populate_by_name": True}


class AuditLogResponse(BaseModel):
    logs: list[AuditLogOut]
    total: int


# ── Generic responses ─────────────────────────────────────────────

class MessageResponse(BaseModel):
    message: str


class ErrorDetail(BaseModel):
    message: str
    status: Optional[int] = None


class ErrorResponse(BaseModel):
    error: ErrorDetail