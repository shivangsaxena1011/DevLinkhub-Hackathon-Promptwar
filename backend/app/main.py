"""CIVIC PULSE FastAPI Application Entrypoint."""

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from app.api.routes import router as api_router
from app.core.config import APP_NAME, APP_VERSION, TAGLINE
from app.data.seed import seed_database

STATIC_DIR = Path(__file__).resolve().parent / "static"

# Ensure database schema and synthetic demo dataset are initialized on import/startup
seed_database(force=False)

app = FastAPI(
    title=f"{APP_NAME} — Government Service Failure Intelligence API",
    description=TAGLINE,
    version=APP_VERSION,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    return response

app.include_router(api_router)


@app.get("/health", tags=["System"])
def health_check():
    return {"status": "ok", "service": APP_NAME, "version": APP_VERSION, "mode": "SYNTHETIC_DEMO"}


@app.get("/", include_in_schema=False)
def serve_command_centre():
    index_file = STATIC_DIR / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return JSONResponse({"service": APP_NAME, "docs": "/docs", "api": "/api/v1/command/overview"})
