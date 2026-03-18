"""
app/services/catalyst_db.py
─────────────────────────────────────────────────────────────────
Async wrapper around the Zoho Catalyst Datastore REST API.

Catalyst Datastore does not have an official async Python SDK, so
we use httpx (async HTTP client) to call the REST endpoints directly.
This is the recommended approach for async FastAPI applications.

Catalyst Datastore REST base:
  GET    /baas/v1/project/<pid>/datastore/table/<name>/row
  POST   /baas/v1/project/<pid>/datastore/table/<name>/row
  PUT    /baas/v1/project/<pid>/datastore/table/<name>/row/<rowid>
  DELETE /baas/v1/project/<pid>/datastore/table/<name>/row/<rowid>

Authentication: Catalyst injects a special  X-Catalyst-SDK-Auth
header automatically when running inside a Catalyst function.
For local dev, you must supply a Catalyst OAuth token.
─────────────────────────────────────────────────────────────────
"""

import os
import httpx
from typing import Optional, Any


CATALYST_BASE = os.getenv("CATALYST_BASE_URL", "https://api.catalyst.zoho.com")
CATALYST_PROJECT_ID = os.getenv("CATALYST_PROJECT_ID", "")
CATALYST_TOKEN = os.getenv("CATALYST_TOKEN", "")          # local dev only


def _headers() -> dict:
    """Build auth headers. Inside Catalyst functions the token is injected
    automatically by the runtime via environment — we just pass it along."""
    token = CATALYST_TOKEN or os.getenv("CATALYST_TOKEN", "")
    h = {"Content-Type": "application/json", "Accept": "application/json"}
    if token:
        h["Authorization"] = f"Zoho-oauthtoken {token}"
    return h


def _url(table: str, row_id: Optional[str] = None) -> str:
    base = f"{CATALYST_BASE}/baas/v1/project/{CATALYST_PROJECT_ID}/datastore/table/{table}/row"
    return f"{base}/{row_id}" if row_id else base


# ── CRUD helpers ──────────────────────────────────────────────────

async def get_all_rows(table: str) -> list[dict]:
    """Fetch all rows from a Catalyst Datastore table."""
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.get(_url(table), headers=_headers())
        r.raise_for_status()
        data = r.json()
        # Catalyst wraps rows in  {"data": [...]}  or  {"data": {"row": [...]}}
        if isinstance(data.get("data"), list):
            return data["data"]
        if isinstance(data.get("data"), dict):
            return data["data"].get("row", [])
        return []


async def get_row(table: str, row_id: str) -> Optional[dict]:
    """Fetch a single row by ROWID. Returns None if not found."""
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.get(_url(table, row_id), headers=_headers())
        if r.status_code == 404:
            return None
        r.raise_for_status()
        data = r.json()
        return data.get("data", {})


async def insert_row(table: str, payload: dict) -> dict:
    """Insert a new row. Returns the created row including ROWID."""
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.post(_url(table), headers=_headers(), json=payload)
        r.raise_for_status()
        return r.json().get("data", {})


async def update_row(table: str, row_id: str, payload: dict) -> dict:
    """Update an existing row by ROWID."""
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.put(_url(table, row_id), headers=_headers(), json=payload)
        r.raise_for_status()
        return r.json().get("data", {})


async def delete_row(table: str, row_id: str) -> bool:
    """Delete a row by ROWID. Returns True on success."""
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.delete(_url(table, row_id), headers=_headers())
        r.raise_for_status()
        return True


# ── Domain helpers ────────────────────────────────────────────────

def sanitize_user(row: dict) -> dict:
    """Strip PasswordHash and normalise field names for API responses."""
    return {
        "id":        str(row.get("ROWID", "")),
        "name":      row.get("Name", ""),
        "email":     row.get("Email", ""),
        "phone":     row.get("Phone", "") or "",
        "roleId":    str(row.get("RoleID", "")),
        "orgId":     str(row.get("OrgID", "")),
        "isActive":  row.get("IsActive", True) in (True, "true", "True", 1),
        "createdAt": str(row.get("CREATEDTIME", "")),
    }


def sanitize_org(row: dict) -> dict:
    return {
        "id":   str(row.get("ROWID", "")),
        "name": row.get("Name", ""),
        "plan": row.get("Plan", "free"),
    }


def sanitize_role(row: dict) -> dict:
    import json
    perms = row.get("Permissions", "[]")
    try:
        perms = json.loads(perms) if isinstance(perms, str) else perms
    except Exception:
        perms = []
    return {
        "id":          str(row.get("ROWID", "")),
        "name":        row.get("Name", ""),
        "permissions": perms,
    }


async def write_audit(
    user_id: str, org_id: str, action: str, description: str
) -> None:
    """Fire-and-forget audit log write. Swallows exceptions so a logging
    failure never breaks the main request."""
    try:
        await insert_row("AuditLogs", {
            "UserID":      user_id,
            "OrgID":       org_id,
            "Action":      action,
            "Description": description,
        })
    except Exception:
        pass