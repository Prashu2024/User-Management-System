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
from typing import Any, Dict, List, Optional

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)

settings = get_settings()
CATALYST_BASE = settings.catalyst_base_url.rstrip("/")
CATALYST_PROJECT_ID = settings.catalyst_project_id
CATALYST_TOKEN = settings.catalyst_token


def _headers() -> dict[str, str]:
    headers = {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "Environment": "Development",
    }
    if not CATALYST_TOKEN:
        logger.error("CATALYST_TOKEN is empty")
        return headers

    headers["Authorization"] = f"Zoho-oauthtoken {CATALYST_TOKEN}"
    return headers


def _url(table: str, row_id: Optional[str] = None) -> str:
    base = f"{CATALYST_BASE}/baas/v1/project/{CATALYST_PROJECT_ID}/table/{table}/row"
    return f"{base}/{row_id}" if row_id else base


def _log_response(response: httpx.Response) -> None:
    logger.debug("Response: %s %s", response.status_code, response.text[:300])


def _extract_data(payload: dict) -> Any:
    data = payload.get("data", [])
    if isinstance(data, list):
        return data
    return data


async def get_all_rows(table: str) -> List[Dict[str, Any]]:
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.get(_url(table), headers=_headers())
        _log_response(response)
        response.raise_for_status()

    data = _extract_data(response.json())
    return data if isinstance(data, list) else [data]


async def get_all_users() -> List[Dict[str, Any]]:
    return await get_all_rows("Users")


async def get_row(table: str, row_id: str) -> Optional[Dict[str, Any]]:
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.get(_url(table, row_id), headers=_headers())
        _log_response(response)
        if response.status_code == 404:
            return None
        response.raise_for_status()

    data = _extract_data(response.json())
    if isinstance(data, list):
        return data[0] if data else None
    return data


async def insert_row(table: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    body = [payload]
    logger.debug("POST %s body=%s", _url(table), body)

    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.post(_url(table), headers=_headers(), json=body)
        _log_response(response)
        response.raise_for_status()

    data = _extract_data(response.json())
    if isinstance(data, list):
        return data[0] if data else {}
    return data or {}


async def update_row(table: str, row_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    logger.debug("PUT %s body=%s", _url(table, row_id), payload)

    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.put(_url(table, row_id), headers=_headers(), json=payload)
        _log_response(response)
        response.raise_for_status()

    data = _extract_data(response.json())
    if isinstance(data, list):
        return data[0] if data else {}
    return data or {}


async def delete_row(table: str, row_id: str) -> bool:
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.delete(_url(table, row_id), headers=_headers())
        _log_response(response)
        response.raise_for_status()
    return True


def sanitize_user(row: dict) -> dict:
    return {
        "id": str(row.get("ROWID", "")),
        "name": row.get("Name", ""),
        "email": row.get("Email", ""),
        "phone": row.get("Phone", "") or "",
        "roleId": str(row.get("RoleID", "")),
        "orgId": str(row.get("OrgID", "")),
        "isActive": row.get("IsActive", True) in (True, "true", "True", 1),
        "createdAt": str(row.get("CREATEDTIME", "")),
    }


def sanitize_org(row: dict) -> dict:
    return {
        "id": str(row.get("ROWID", "")),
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
        "id": str(row.get("ROWID", "")),
        "name": row.get("Name", ""),
        "permissions": perms,
    }


async def create_user(user_data: Dict[str, Any]) -> Dict[str, Any]:
    payload = {
        "Name": user_data["name"],
        "Email": user_data["email"],
        "PasswordHash": user_data["password_hash"],
        "OrgID": user_data["org_id"],
        "RoleID": user_data["role_id"],
        "IsActive": True,
    }
    if user_data.get("phone"):
        payload["Phone"] = user_data["phone"]
    return await insert_row("Users", payload)


async def create_organization(org_data: Dict[str, Any]) -> Dict[str, Any]:
    return await insert_row(
        "Organizations",
        {
            "Name": org_data["name"],
            "Plan": org_data.get("plan", "free"),
            "IsActive": org_data.get("is_active", True),
        },
    )


async def create_role(role_data: Dict[str, Any]) -> Dict[str, Any]:
    return await insert_row(
        "Roles",
        {
            "Name": role_data["name"],
            "OrgID": role_data["org_id"],
            "Permissions": role_data.get("permissions", "[]"),
        },
    )


async def write_audit(user_id: str, org_id: str, action: str, description: str) -> None:
    try:
        await insert_row(
            "AuditLogs",
            {
                "UserID": user_id,
                "OrgID": org_id,
                "Action": action,
                "Description": description,
            },
        )
    except Exception as exc:
        logger.warning("Audit write failed (non-fatal): %s", exc)
