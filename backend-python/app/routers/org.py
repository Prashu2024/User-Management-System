"""
app/routers/org.py
─────────────────────────────────────────────────────────────────
Organisation, Role, and Audit Log endpoints:

  GET  /api/v1/org/stats       → dashboard stats
  GET  /api/v1/org/roles       → list roles for org
  POST /api/v1/org/roles       → create a new role  [admin]
  GET  /api/v1/org/audit       → paginated audit log [admin]
─────────────────────────────────────────────────────────────────
"""

import json
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.schemas import (
    RoleListResponse, RoleOut, CreateRoleRequest,
    OrgStatsResponse, AuditLogResponse, AuditLogOut, MessageResponse,
)
from app.services import catalyst_db as db
from app.middleware.auth import require_auth, require_permission, require_role

router = APIRouter(prefix="/org", tags=["Organisation"])


# ── GET /org/stats ────────────────────────────────────────────────

@router.get("/stats", response_model=OrgStatsResponse)
async def get_stats(token_data: dict = Depends(require_auth)):
    org_id = token_data["org_id"]

    # Fetch all tables in parallel
    import asyncio
    all_users, all_roles, all_audit = await asyncio.gather(
        db.get_all_rows("Users"),
        db.get_all_rows("Roles"),
        db.get_all_rows("AuditLogs"),
    )

    # Filter to this org
    org_users = [u for u in all_users if str(u.get("OrgID", "")) == str(org_id)]
    org_roles = [r for r in all_roles if str(r.get("OrgID", "")) == str(org_id)]
    org_audit = [a for a in all_audit if str(a.get("OrgID", "")) == str(org_id)]

    # Role breakdown
    role_breakdown = []
    for role_row in org_roles:
        count = sum(
            1 for u in org_users
            if str(u.get("RoleID", "")) == str(role_row.get("ROWID", ""))
        )
        role_breakdown.append({"role": role_row.get("Name", ""), "count": count})

    # Monthly growth
    now = datetime.now(timezone.utc)
    def in_month(row: dict, year: int, month: int) -> bool:
        ts = row.get("CREATEDTIME", "")
        try:
            dt = datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
            return dt.year == year and dt.month == month
        except Exception:
            return False

    this_month = sum(1 for u in org_users if in_month(u, now.year, now.month))
    prev_month = now.month - 1 or 12
    prev_year  = now.year if now.month > 1 else now.year - 1
    last_month = sum(1 for u in org_users if in_month(u, prev_year, prev_month))
    user_growth = round(((this_month - last_month) / last_month) * 100) if last_month else 0

    active = sum(
        1 for u in org_users
        if u.get("IsActive", True) in (True, "true", "True", 1)
    )

    return OrgStatsResponse(
        totalUsers=len(org_users),
        activeUsers=active,
        totalRoles=len(org_roles),
        auditCount=len(org_audit),
        roleBreakdown=role_breakdown,
        userGrowth=user_growth,
    )


# ── GET /org/roles ────────────────────────────────────────────────

@router.get("/roles", response_model=RoleListResponse)
async def list_roles(token_data: dict = Depends(require_auth)):
    org_id   = token_data["org_id"]
    all_rows = await db.get_all_rows("Roles")
    roles    = [
        db.sanitize_role(r) for r in all_rows
        if str(r.get("OrgID", "")) == str(org_id)
    ]
    return RoleListResponse(roles=[RoleOut(**r) for r in roles])


# ── POST /org/roles ───────────────────────────────────────────────

@router.post("/roles", status_code=status.HTTP_201_CREATED)
async def create_role(
    body: CreateRoleRequest,
    token_data: dict = Depends(require_role("admin")),
):
    org_id = token_data["org_id"]
    row    = await db.insert_row("Roles", {
        "Name":        body.name.strip(),
        "OrgID":       org_id,
        "Permissions": json.dumps(body.permissions),
    })
    return {"role": db.sanitize_role(row)}


# ── GET /org/audit ────────────────────────────────────────────────

@router.get("/audit", response_model=AuditLogResponse)
async def get_audit_logs(
    page:  int = Query(1,  ge=1),
    limit: int = Query(20, ge=1, le=100),
    token_data: dict = Depends(require_role("admin")),
):
    org_id   = token_data["org_id"]
    all_rows = await db.get_all_rows("AuditLogs")

    org_logs = [r for r in all_rows if str(r.get("OrgID", "")) == str(org_id)]
    # Sort newest first
    org_logs.sort(key=lambda r: str(r.get("CREATEDTIME", "")), reverse=True)

    total = len(org_logs)
    start = (page - 1) * limit
    paged = org_logs[start: start + limit]

    logs = [
        AuditLogOut(
            id=str(r.get("ROWID", "")),
            userId=str(r.get("UserID", "")),
            action=r.get("Action", ""),
            description=r.get("Description", ""),
            createdAt=str(r.get("CREATEDTIME", "")),
        )
        for r in paged
    ]
    return AuditLogResponse(logs=logs, total=total)