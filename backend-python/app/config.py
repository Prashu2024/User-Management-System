"""
app/config.py — Pydantic BaseSettings
All values are read from the .env file (local dev) or
Catalyst Console → Functions → Environment Variables (production).
"""

from pydantic_settings import BaseSettings, SettingsConfigDict
from functools import lru_cache


class Settings(BaseSettings):
    # ── JWT ──────────────────────────────────────────────────────
    jwt_secret:              str = "dev_secret_CHANGE_ME_in_production"
    jwt_refresh_secret:      str = "dev_refresh_CHANGE_ME_in_production"
    jwt_algorithm:           str = "HS256"
    jwt_expires_minutes:     int = 15
    jwt_refresh_expires_days: int = 7

    # ── App ──────────────────────────────────────────────────────
    app_name:    str  = "UMS SaaS API"
    debug:       bool = True           # set False in production .env
    api_version: str  = "v1"

    # ── CORS ─────────────────────────────────────────────────────
    allowed_origins: str = "http://localhost:3000,http://localhost:5173"

    @property
    def origins_list(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]

    # ── Zoho Catalyst ─────────────────────────────────────────────
    catalyst_project_id: str = ""
    catalyst_token:      str = ""
    catalyst_base_url:   str = "https://api.catalyst.zoho.in"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",          # ignore unknown keys in .env
    )


@lru_cache()
def get_settings() -> Settings:
    return Settings()