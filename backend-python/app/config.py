"""
app/config.py
─────────────────────────────────────────────────────────────────
Central configuration via Pydantic BaseSettings.
All values are read from environment variables at runtime.

In Zoho Catalyst: set these in Console → Functions → Environment Variables.
Locally: create a  .env  file in backend-python/ for development.
─────────────────────────────────────────────────────────────────
"""

from pydantic_settings import BaseSettings, SettingsConfigDict
from functools import lru_cache


class Settings(BaseSettings):
    # ── JWT ──────────────────────────────────────────────────────
    jwt_secret: str = "dev_secret_CHANGE_ME_in_production"
    jwt_refresh_secret: str = "dev_refresh_CHANGE_ME_in_production"
    jwt_algorithm: str = "HS256"
    jwt_expires_minutes: int = 15          # access token lifetime
    jwt_refresh_expires_days: int = 7      # refresh token lifetime

    # ── App ──────────────────────────────────────────────────────
    app_name: str = "UMS SaaS API"
    debug: bool = False
    api_version: str = "v1"

    # ── CORS ─────────────────────────────────────────────────────
    # Comma-separated list of allowed frontend origins
    allowed_origins: str = "http://localhost:3000,http://localhost:5173"

    @property
    def origins_list(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )


@lru_cache()
def get_settings() -> Settings:
    """Cached singleton — settings are read once at startup."""
    return Settings()