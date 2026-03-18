"""
app/main.py
─────────────────────────────────────────────────────────────────
FastAPI application factory.

Zoho Catalyst Python Function entry point is this file.
Catalyst calls the WSGI/ASGI handler via the  handler  variable.

Local dev:
    uvicorn app.main:app --reload --port 8000

Catalyst deployment:
    The platform auto-detects the  app  FastAPI instance.
─────────────────────────────────────────────────────────────────
"""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import auth, users, org

settings = get_settings()

# ── App instance ──────────────────────────────────────────────────
app = FastAPI(
    title=settings.app_name,
    description="Production SaaS User Management System — FastAPI + Zoho Catalyst",
    version=settings.api_version,
    docs_url="/docs",         # Swagger UI  → /docs
    redoc_url="/redoc",       # ReDoc       → /redoc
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

# ── Global exception handler ──────────────────────────────────────
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"error": {"message": "Internal server error", "status": 500}},
    )

# ── Routers ───────────────────────────────────────────────────────
PREFIX = f"/api/{settings.api_version}"

app.include_router(auth.router,  prefix=PREFIX)
app.include_router(users.router, prefix=PREFIX)
app.include_router(org.router,   prefix=PREFIX)

# ── Health check ─────────────────────────────────────────────────
@app.get("/health", tags=["Health"])
async def health():
    return {"status": "ok", "version": settings.api_version}

@app.get("/", tags=["Health"])
async def root():
    return {
        "app":     settings.app_name,
        "version": settings.api_version,
        "docs":    "/docs",
    }

# ── Catalyst ASGI handler (required by Catalyst runtime) ─────────
handler = app