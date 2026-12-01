import os
import secrets
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = Path("/tmp/civic_pulse_data") if os.getenv("VERCEL") else (BASE_DIR / "data")
DATA_DIR.mkdir(parents=True, exist_ok=True)

APP_NAME = "CIVIC PULSE"
APP_VERSION = "1.0.0"
TAGLINE = "Don't just resolve complaints. Eliminate the reasons they happen."

# Environment-driven secrets (generate ephemeral secret in cloud if env var is omitted)
_DEFAULT_DEV_SECRET = secrets.token_hex(32) if os.getenv("VERCEL") else "civic-pulse-local-dev-secret-2026"
JWT_SECRET = os.getenv("CIVIC_PULSE_JWT_SECRET", _DEFAULT_DEV_SECRET)
JWT_EXPIRY_HOURS = int(os.getenv("CIVIC_PULSE_JWT_EXPIRY_HOURS", "12"))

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
