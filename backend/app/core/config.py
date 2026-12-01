import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent.parent
IS_SERVERLESS = bool(os.getenv("VERCEL"))
DATA_DIR = Path("/tmp/civic_pulse_data") if IS_SERVERLESS else (BASE_DIR / "data")
DATA_DIR.mkdir(parents=True, exist_ok=True)

APP_NAME = "CIVIC PULSE"
APP_VERSION = "1.0.0"
TAGLINE = "Don't just resolve complaints. Eliminate the reasons they happen."

# Environment-driven secrets: fail fast in production if CIVIC_PULSE_JWT_SECRET is missing
_env_jwt = os.getenv("CIVIC_PULSE_JWT_SECRET")
if IS_SERVERLESS and not _env_jwt:
    raise RuntimeError("CIVIC_PULSE_JWT_SECRET environment variable must be configured in production.")
JWT_SECRET = _env_jwt or "civic-pulse-local-dev-secret-2026"
JWT_EXPIRY_HOURS = int(os.getenv("CIVIC_PULSE_JWT_EXPIRY_HOURS", "12"))

# Demo-mode controls (disable controlled 1-click demo login in strict production)
DEMO_MODE_ENABLED = os.getenv("CIVIC_PULSE_DEMO_MODE", "1") == "1"

# Restricted CORS origins (override via ALLOWED_ORIGINS comma-separated env var)
_raw_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "https://devlinkhub-hackathon-promptwar.vercel.app,http://localhost:3000,http://127.0.0.1:3000",
)
ALLOWED_ORIGINS = [o.strip() for o in _raw_origins.split(",") if o.strip()]

# Database configuration: defaults to zero-setup local SQLite; supports PostgreSQL+PostGIS via DATABASE_URL
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{DATA_DIR / 'civic_pulse.db'}")
SQLITE_PATH = os.getenv("CIVIC_PULSE_SQLITE_PATH", str(DATA_DIR / "civic_pulse.db"))

# Optional external LLM provider (defaults to 'local_grounded' — zero paid APIs required)
LLM_PROVIDER = os.getenv("CIVIC_PULSE_LLM_PROVIDER", "local_grounded")
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")

# Governance & Epistemic Provenance Metadata
PROVENANCE_NOTICE = (
    "DEMONSTRATION MODE: All seeded datasets, infrastructure states, forecasts, and counterfactual "
    "simulations are clearly labelled synthetic data created for Madhya Pradesh civic-intelligence "
    "demonstration. CIVIC PULSE is NOT connected to live Government of Madhya Pradesh systems."
)

GOVERNANCE_POLICIES = [
    "No autonomous government actions: every intervention requires explicit human officer approval.",
    "No automated adverse decisions against citizens or individual government officers.",
    "Mandatory PII redaction at ingestion; public and analytical maps use aggregated block geographies.",
    "All forecasts report uncertainty intervals and are statistical risk estimates, not guaranteed outcomes.",
    "All What-If scenarios are hypothetical counterfactual simulations, not proven causal impact.",
]
