"""
tests/test_auth.py
─────────────────────────────────────────────────────────────────
Unit tests for the auth router using FastAPI's TestClient
with mocked Catalyst Datastore calls so no live DB is needed.
─────────────────────────────────────────────────────────────────
"""

import pytest
from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


# ── Mock data ─────────────────────────────────────────────────────

MOCK_ORG = {"ROWID": "1", "Name": "Test Org", "Plan": "free", "IsActive": True}
MOCK_ROLE = {"ROWID": "10", "Name": "admin", "OrgID": "1", "Permissions": '["create_user"]'}
MOCK_USER = {
    "ROWID": "100",
    "Name": "Admin User",
    "Email": "admin@test.com",
    "PasswordHash": "$2b$12$KIXsLz2y.TQBbXtVN.KQEuDOO/pGVNuNZT0RNAlLjJM3BcJFHarry",  # Admin@123
    "OrgID": "1",
    "RoleID": "10",
    "IsActive": True,
    "Phone": "",
    "CREATEDTIME": "2024-01-01T00:00:00Z",
}


# ── Tests ─────────────────────────────────────────────────────────

def test_health():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_root():
    r = client.get("/")
    assert r.status_code == 200
    assert "docs" in r.json()


@patch("app.routers.auth.db.get_all_rows", new_callable=AsyncMock, return_value=[])
@patch("app.routers.auth.db.insert_row",   new_callable=AsyncMock)
@patch("app.routers.auth.db.write_audit",  new_callable=AsyncMock)
def test_signup_success(mock_audit, mock_insert, mock_get_all):
    """Signup creates org, roles, and user — returns tokens."""
    call_count = 0

    async def mock_insert_side(table, payload):
        nonlocal call_count
        call_count += 1
        if table == "Organizations":
            return {**MOCK_ORG, "ROWID": "1"}
        if table == "Roles":
            return {**MOCK_ROLE, "ROWID": str(call_count + 9)}
        if table == "Users":
            return {**MOCK_USER}
        return {}

    mock_insert.side_effect = mock_insert_side

    r = client.post("/api/v1/auth/signup", json={
        "name": "Admin User",
        "email": "admin@test.com",
        "password": "Admin@123",
        "orgName": "Test Org",
    })
    assert r.status_code == 201
    data = r.json()
    assert "token" in data
    assert "refreshToken" in data
    assert data["role"] == "admin"


def test_signup_weak_password():
    """Signup rejects password without uppercase + number."""
    r = client.post("/api/v1/auth/signup", json={
        "name": "Test", "email": "t@t.com",
        "password": "weakpass", "orgName": "Org",
    })
    assert r.status_code == 422


def test_signup_invalid_email():
    r = client.post("/api/v1/auth/signup", json={
        "name": "Test", "email": "not-an-email",
        "password": "Strong@123", "orgName": "Org",
    })
    assert r.status_code == 422


def test_list_users_requires_auth():
    """Unauthenticated request to /users is rejected."""
    r = client.get("/api/v1/users")
    assert r.status_code == 403


def test_validate_token_missing():
    r = client.post("/api/v1/auth/validate", json={"token": ""})
    assert r.status_code == 401


def test_refresh_invalid_token():
    r = client.post("/api/v1/auth/refresh", json={"refreshToken": "bad.token.here"})
    assert r.status_code == 401