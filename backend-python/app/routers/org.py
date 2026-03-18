"""
app/routers/org.py  —  Org / Role / Audit
GET  /api/v1/org/stats
GET  /api/v1/org/roles
POST /api/v1/org/roles   [admin]
GET  /api/v1/org/audit   [admin]
"""

import json, asyncio
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Query, status

from app.schemas import (
    RoleListResponse, RoleOut, CreateRoleRequest,
    OrgStatsResponse, AuditLogResponse, AuditLogOut,
)
from app.services import catalyst_db as db
from app.middleware.auth import require_auth, require_role

router = APIRouter(prefix="/org", tags=["Organisation"])


@router.get("/stats", response_model=OrgStatsResponse)
async def get_stats(token_data: dict = Depends(require_auth)):
    org_id = token_data["org_id"]

    all_users, all_roles, all_audit = await asyncio.gather(
        db.get_all_rows("Users"),
        db.get_all_rows("Roles"),
        db.get_all_rows("AuditLogs"),
    )

    org_users = [u for u in all_users if str(u.get("OrgID", "")) == str(org_id)]
    org_roles = [r for r in all_roles if str(r.get("OrgID", "")) == str(org_id)]
    org_audit = [a for a in all_audit if str(a.get("OrgID", "")) == str(org_id)]

    role_breakdown = [
        {
            "role":  r.get("Name", ""),
            "count": sum(1 for u in org_users
                         if str(u.get("RoleID", "")) == str(r.get("ROWID", ""))),
        }
        for r in org_roles
    ]

    now = datetime.now(timezone.utc)

    def in_month(row, year, month):
        try:
            dt = datetime.fromisoformat(str(row.get("CREATEDTIME", "")).replace("Z", "+00:00"))
            return dt.year == year and dt.month == month
        except Exception:
            return False

    this_month = sum(1 for u in org_users if in_month(u, now.year, now.month))
    prev_m = now.month - 1 or 12
    prev_y = now.year if now.month > 1 else now.year - 1
    last_month = sum(1 for u in org_users if in_month(u, prev_y, prev_m))
    user_growth = round(((this_month - last_month) / last_month) * 100) if last_month else 0

    active = sum(1 for u in org_users
                 if u.get("IsActive", True) in (True, "true", "True", 1))

    return OrgStatsResponse(
        totalUsers=len(org_users), activeUsers=active,
        totalRoles=len(org_roles), auditCount=len(org_audit),
        roleBreakdown=role_breakdown, userGrowth=user_growth,
    )


@router.get("/roles", response_model=RoleListResponse)
async def list_roles(token_data: dict = Depends(require_auth)):
    org_id   = token_data["org_id"]
    all_rows = await db.get_all_rows("Roles")
    roles    = [db.sanitize_role(r) for r in all_rows
                if str(r.get("OrgID", "")) == str(org_id)]
    return RoleListResponse(roles=[RoleOut(**r) for r in roles])


@router.post("/roles", status_code=status.HTTP_201_CREATED)
async def create_role(
    body: CreateRoleRequest,
    token_data: dict = Depends(require_role("admin")),
):
    org_id = token_data["org_id"]
    row = await db.insert_row("Roles", {
        "Name":        body.name.strip(),
        "OrgID":       org_id,
        "Permissions": json.dumps(body.permissions),
    })
    return {"role": db.sanitize_role(row)}


@router.get("/audit", response_model=AuditLogResponse)
async def get_audit_logs(
    page:  int = Query(1,  ge=1),
    limit: int = Query(20, ge=1, le=100),
    token_data: dict = Depends(require_role("admin")),
):
    org_id   = token_data["org_id"]
    all_rows = await db.get_all_rows("AuditLogs")
    org_logs = [r for r in all_rows if str(r.get("OrgID", "")) == str(org_id)]
    org_logs.sort(key=lambda r: str(r.get("CREATEDTIME", "")), reverse=True)

    total = len(org_logs)
    paged = org_logs[(page - 1) * limit: page * limit]

    return AuditLogResponse(
        logs=[
            AuditLogOut(
                id=str(r.get("ROWID", "")),
                userId=str(r.get("UserID", "")),
                action=r.get("Action", ""),
                description=r.get("Description", ""),
                createdAt=str(r.get("CREATEDTIME", "")),
            )
            for r in paged
        ],
        total=total,
    )