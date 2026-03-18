"""
app/services/catalyst_db.py
─────────────────────────────────────────────────────────────────
Async wrapper around the Zoho Catalyst Datastore REST API.

URL pattern (India region):
  GET    https://api.catalyst.zoho.in/baas/v1/project/<pid>/table/<table>/row
  POST   https://api.catalyst.zoho.in/baas/v1/project/<pid>/table/<table>/row
  PUT    https://api.catalyst.zoho.in/baas/v1/project/<pid>/table/<table>/row/<rowid>
  DELETE https://api.catalyst.zoho.in/baas/v1/project/<pid>/table/<table>/row/<rowid>

Auth header for local dev (Zoho self-client OAuth token):
  Authorization: Zoho-oauthtoken 1000.xxxx...

The token MUST have scope:  ZohoCatalyst.datastore.ALL
─────────────────────────────────────────────────────────────────
"""

import json
import logging
import httpx
from typing import Optional
from app.config import get_settings

logger = logging.getLogger(__name__)

# ── Read settings once at import time ─────────────────────────────
_s = get_settings()

CATALYST_BASE       = _s.catalyst_base_url.rstrip("/")
CATALYST_PROJECT_ID = _s.catalyst_project_id
CATALYST_TOKEN      = _s.catalyst_token


# ── Helpers ────────────────────────────────────────────────────────

def _headers() -> dict:
    """
    Build Catalyst API request headers.

    The Authorization header MUST be exactly:
        Zoho-oauthtoken <your_token>

    The token must have been generated with the scope:
        ZohoCatalyst.datastore.ALL
    (or at minimum ZohoCatalyst.datastore.READ and .WRITE)
    """
    h = {
        "Content-Type": "application/json",
        "Accept":       "application/json",
    }
    token = CATALYST_TOKEN
    if token:
        h["Authorization"] = f"Zoho-oauthtoken {token}"
    else:
        logger.error("CATALYST_TOKEN is empty — all Datastore requests will fail with 401")
    return h


def _url(table: str, row_id: Optional[str] = None) -> str:
    """
    Build the Datastore row URL.
    table  → table name string (e.g. "Users") or numeric table ID
    row_id → numeric ROWID string for single-row operations
    """
    base = (
        f"{CATALYST_BASE}/baas/v1/project/{CATALYST_PROJECT_ID}"
        f"/datastore/table/{table}/row"
    )
    return f"{base}/{row_id}" if row_id else base


# ── CRUD helpers ────────────────────────────────────────────────────

async def get_all_rows(table: str) -> list[dict]:
    """Fetch every row from a Catalyst Datastore table."""
    url = _url(table)
    logger.debug(f"GET {url}")
    async with httpx.AsyncClient(timeout=20) as client:
        r = await client.get(url, headers=_headers())
        _log_response(r)
        r.raise_for_status()
        return _extract_rows(r.json())


async def get_row(table: str, row_id: str) -> Optional[dict]:
    """Fetch a single row by ROWID.  Returns None if not found."""
    url = _url(table, row_id)
    logger.debug(f"GET {url}")
    async with httpx.AsyncClient(timeout=20) as client:
        r = await client.get(url, headers=_headers())
        if r.status_code == 404:
            return None
        _log_response(r)
        r.raise_for_status()
        data = r.json().get("data", {})
        # single-row response can be wrapped in {"row": {...}}
        if isinstance(data, dict) and "row" in data:
            return data["row"]
        return data


async def insert_row(table: str, payload: dict) -> dict:
    """
    Insert a new row.

    Catalyst POST body format:  {"data": [{...columns...}]}
    Catalyst response format:   {"data": [{...columns including ROWID...}]}
    """
    url  = _url(table)
    body = {"data": [payload]}
    logger.debug(f"POST {url}  body={body}")
    async with httpx.AsyncClient(timeout=20) as client:
        r = await client.post(url, headers=_headers(), json=body)
        _log_response(r)
        r.raise_for_status()
        return _extract_first(r.json())


async def update_row(table: str, row_id: str, payload: dict) -> dict:
    """
    Update an existing row.

    Catalyst PUT body format:  {"data": {...columns...}}
    """
    url  = _url(table, row_id)
    body = {"data": payload}
    logger.debug(f"PUT {url}  body={body}")
    async with httpx.AsyncClient(timeout=20) as client:
        r = await client.put(url, headers=_headers(), json=body)
        _log_response(r)
        r.raise_for_status()
        return r.json().get("data", {})


async def delete_row(table: str, row_id: str) -> bool:
    """Delete a row by ROWID."""
    url = _url(table, row_id)
    logger.debug(f"DELETE {url}")
    async with httpx.AsyncClient(timeout=20) as client:
        r = await client.delete(url, headers=_headers())
        _log_response(r)
        r.raise_for_status()
        return True


# ── Response parsing helpers ────────────────────────────────────────

def _extract_rows(resp: dict) -> list[dict]:
    """Normalise the various shapes Catalyst returns for row lists."""
    payload = resp.get("data", [])
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        rows = payload.get("row", [])
        if isinstance(rows, dict):
            return [rows]
        return rows or []
    return []


def _extract_first(resp: dict) -> dict:
    """Extract the first row from an insert response."""
    payload = resp.get("data", {})
    if isinstance(payload, list) and payload:
        return payload[0]
    if isinstance(payload, dict):
        # Some Catalyst versions wrap in {"row": {...}}
        if "row" in payload:
            row = payload["row"]
            return row[0] if isinstance(row, list) else row
        return payload
    return {}


def _log_response(r: httpx.Response) -> None:
    """Log status + body for every Catalyst API response (helps debugging)."""
    try:
        body = r.json()
    except Exception:
        body = r.text
    if r.is_error:
        logger.error(f"Catalyst API {r.status_code} ← {r.url}\n  response: {body}")
    else:
        logger.debug(f"Catalyst API {r.status_code} ← {r.url}")


# ── Domain sanitisers ───────────────────────────────────────────────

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
    """Fire-and-forget audit log — never raises."""
    try:
        await insert_row("AuditLogs", {
            "UserID":      user_id,
            "OrgID":       org_id,
            "Action":      action,
            "Description": description,
        })
    except Exception as e:
        logger.warning(f"Audit write failed (non-fatal): {e}")