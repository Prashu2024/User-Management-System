"""
app/main.py — FastAPI application factory
Local dev:  uvicorn app.main:app --reload --port 8000
"""

import logging
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import auth, users, org

settings = get_settings()

# ── Logging — shows all DEBUG messages from catalyst_db ───────────
logging.basicConfig(
    level=logging.DEBUG if settings.debug else logging.INFO,
    format="%(levelname)s  %(name)s  %(message)s",
)
# Show Catalyst API errors even in production
logging.getLogger("app.services.catalyst_db").setLevel(logging.DEBUG)

# ── App ───────────────────────────────────────────────────────────
app = FastAPI(
    title=settings.app_name,
    description="UMS SaaS — FastAPI + Zoho Catalyst",
    version=settings.api_version,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

# ── CORS ──────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Global exception handler — logs the real error ────────────────
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logging.getLogger("app.main").error(
        f"Unhandled exception on {request.method} {request.url.path}: "
        f"{type(exc).__name__}: {exc}"
    )
    return JSONResponse(
        status_code=500,
        content={"error": {"message": str(exc), "type": type(exc).__name__}},
    )

# ── Routers ───────────────────────────────────────────────────────
PREFIX = f"/api/{settings.api_version}"
app.include_router(auth.router,  prefix=PREFIX)
app.include_router(users.router, prefix=PREFIX)
app.include_router(org.router,   prefix=PREFIX)

# ── Health ────────────────────────────────────────────────────────
@app.get("/health", tags=["Health"])
async def health():
    return {"status": "ok", "version": settings.api_version}

@app.get("/", tags=["Health"])
async def root():
    return {"app": settings.app_name, "version": settings.api_version, "docs": "/docs"}

handler = app