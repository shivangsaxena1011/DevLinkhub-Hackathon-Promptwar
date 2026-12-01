import json
import math
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Dict, Generator, List, Optional

from app.core.config import SQLITE_PATH


def _dict_factory(cursor: sqlite3.Cursor, row: tuple) -> Dict[str, Any]:
    return {col[0]: row[idx] for idx, col in enumerate(cursor.description)}


def get_connection(db_path: Optional[str] = None) -> sqlite3.Connection:
    conn = sqlite3.connect(db_path or SQLITE_PATH, check_same_thread=False)
    conn.row_factory = _dict_factory
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


@contextmanager
def db_session(db_path: Optional[str] = None) -> Generator[sqlite3.Connection, None, None]:
    conn = get_connection(db_path)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: Optional[str] = None) -> None:
    """Initialize all CIVIC PULSE tables and indexes in SQLite."""
    with db_session(db_path) as conn:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                full_name TEXT NOT NULL,
                role TEXT NOT NULL,
                department_code TEXT,
                district_code TEXT,
                password_hash TEXT NOT NULL,
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS departments (
                code TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                service_domain TEXT NOT NULL,
                sla_target_days INTEGER NOT NULL DEFAULT 7,
                official_rule_reference TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS locations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                district_code TEXT NOT NULL,
                district_name TEXT NOT NULL,
                block_code TEXT UNIQUE NOT NULL,
                block_name TEXT NOT NULL,
                ward_cluster TEXT NOT NULL,
                population_est INTEGER NOT NULL,
                centroid_lat REAL NOT NULL,
                centroid_lon REAL NOT NULL,
                is_control_area INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS infrastructure_assets (
                id TEXT PRIMARY KEY,
                asset_code TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL,
                asset_type TEXT NOT NULL,
                district_code TEXT NOT NULL,
                block_code TEXT NOT NULL,
                department_code TEXT NOT NULL,
                lat REAL NOT NULL,
                lon REAL NOT NULL,
                status TEXT NOT NULL,
                health_score REAL NOT NULL,
                capacity_utilization REAL NOT NULL,
                last_maintenance_at TEXT,
                depends_on_asset_ids TEXT NOT NULL DEFAULT '[]',
                data_provenance TEXT NOT NULL DEFAULT 'SYNTHETIC_DEMO'
            );

            CREATE TABLE IF NOT EXISTS grievances (
                id TEXT PRIMARY KEY,
                external_ref TEXT,
                submitted_at TEXT NOT NULL,
                district_code TEXT NOT NULL,
                block_code TEXT NOT NULL,
                department_code TEXT NOT NULL,
                service_type TEXT NOT NULL,
                language TEXT NOT NULL,
                raw_text_redacted TEXT NOT NULL,
                pii_redacted_count INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL,
                is_repeat INTEGER NOT NULL DEFAULT 0,
                is_reopened INTEGER NOT NULL DEFAULT 0,
                sla_violated INTEGER NOT NULL DEFAULT 0,
                cluster_id TEXT,
                duplicate_of_id TEXT,
                data_provenance TEXT NOT NULL DEFAULT 'SYNTHETIC_DEMO'
            );
            CREATE INDEX IF NOT EXISTS idx_grievances_dist_time
                ON grievances (district_code, block_code, submitted_at);

            CREATE TABLE IF NOT EXISTS operational_signals (
                id TEXT PRIMARY KEY,
                recorded_at TEXT NOT NULL,
                district_code TEXT NOT NULL,
                block_code TEXT NOT NULL,
                department_code TEXT NOT NULL,
                asset_id TEXT,
                signal_type TEXT NOT NULL,
                severity REAL NOT NULL,
                duration_hours REAL NOT NULL DEFAULT 0,
                metric_value REAL,
                metric_unit TEXT,
                summary TEXT NOT NULL,
                data_provenance TEXT NOT NULL DEFAULT 'SYNTHETIC_DEMO'
            );
            CREATE INDEX IF NOT EXISTS idx_signals_dist_time
                ON operational_signals (district_code, block_code, recorded_at);

            CREATE TABLE IF NOT EXISTS root_cause_hypotheses (
                id TEXT PRIMARY KEY,
                cluster_key TEXT NOT NULL,
                district_code TEXT NOT NULL,
                block_code TEXT NOT NULL,
                department_code TEXT NOT NULL,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                causal_status TEXT NOT NULL,
                confidence_score REAL NOT NULL,
                supporting_evidence TEXT NOT NULL DEFAULT '[]',
                contradicting_evidence TEXT NOT NULL DEFAULT '[]',
                missing_evidence TEXT NOT NULL DEFAULT '[]',
                investigation_steps TEXT NOT NULL DEFAULT '[]',
                officer_status TEXT NOT NULL DEFAULT 'pending',
                officer_notes TEXT,
                reviewed_by TEXT,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS intervention_scenarios (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                district_code TEXT NOT NULL,
                block_code TEXT NOT NULL,
                department_code TEXT NOT NULL,
                hypothesis_id TEXT,
                intervention_type TEXT NOT NULL,
                parameters TEXT NOT NULL DEFAULT '{}',
                baseline_projection TEXT NOT NULL DEFAULT '{}',
                scenario_projection TEXT NOT NULL DEFAULT '{}',
                estimated_cost_inr REAL NOT NULL DEFAULT 0,
                uncertainty_bounds TEXT NOT NULL DEFAULT '{}',
                assumptions TEXT NOT NULL DEFAULT '[]',
                risks TEXT NOT NULL DEFAULT '[]',
                created_by TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS intervention_ledger (
                id TEXT PRIMARY KEY,
                scenario_id TEXT,
                title TEXT NOT NULL,
                department_code TEXT NOT NULL,
                district_code TEXT NOT NULL,
                block_code TEXT NOT NULL,
                control_block_code TEXT,
                service_type TEXT NOT NULL,
                responsible_role TEXT NOT NULL,
                resources_allocated TEXT NOT NULL,
                estimated_cost_inr REAL NOT NULL DEFAULT 0,
                planned_start TEXT NOT NULL,
                planned_end TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'proposed',
                approved_by TEXT,
                approved_at TEXT,
                pre_metrics TEXT NOT NULL DEFAULT '{}',
                post_metrics TEXT NOT NULL DEFAULT '{}',
                control_pre_metrics TEXT NOT NULL DEFAULT '{}',
                control_post_metrics TEXT NOT NULL DEFAULT '{}',
                outcome_verdict TEXT DEFAULT 'PENDING_OBSERVATION',
                officer_feedback TEXT,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp TEXT NOT NULL,
                actor_username TEXT NOT NULL,
                actor_role TEXT NOT NULL,
                action TEXT NOT NULL,
                resource_type TEXT NOT NULL,
                resource_id TEXT,
                details TEXT NOT NULL DEFAULT '{}',
                ip_address TEXT
            );

            CREATE TABLE IF NOT EXISTS cross_dept_dependencies (
                id TEXT PRIMARY KEY,
                district_code TEXT NOT NULL,
                block_code TEXT NOT NULL,
                source_dept TEXT NOT NULL,
                target_dept TEXT NOT NULL,
                source_service TEXT NOT NULL,
                target_service TEXT NOT NULL,
                mechanism TEXT NOT NULL,
                confidence REAL NOT NULL,
                evidence_refs TEXT NOT NULL DEFAULT '[]',
                alternative_explanation TEXT NOT NULL,
                validation_status TEXT NOT NULL DEFAULT 'pending_review',
                officer_notes TEXT,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS failure_signatures (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                service_domain TEXT NOT NULL,
                feature_vector TEXT NOT NULL,
                matching_features TEXT NOT NULL DEFAULT '[]',
                verified_root_cause TEXT NOT NULL,
                recommended_intervention TEXT NOT NULL,
                is_verified INTEGER NOT NULL DEFAULT 1,
                district_examples TEXT NOT NULL DEFAULT '[]',
                officer_status TEXT NOT NULL DEFAULT 'verified',
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS investigation_reports (
                id TEXT PRIMARY KEY,
                district_code TEXT NOT NULL,
                block_code TEXT NOT NULL,
                department_code TEXT NOT NULL,
                overall_confidence REAL NOT NULL,
                disagreements TEXT NOT NULL DEFAULT '[]',
                established_facts TEXT NOT NULL DEFAULT '[]',
                competing_hypotheses TEXT NOT NULL DEFAULT '[]',
                agents TEXT NOT NULL DEFAULT '[]',
                orchestrator_synthesis TEXT NOT NULL,
                review_status TEXT NOT NULL DEFAULT 'pending_review',
                reviewed_by TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS early_warning_alerts (
                id TEXT PRIMARY KEY,
                district_code TEXT NOT NULL,
                block_code TEXT NOT NULL,
                department_code TEXT NOT NULL,
                severity TEXT NOT NULL,
                alert_type TEXT NOT NULL,
                title TEXT NOT NULL,
                explanation TEXT NOT NULL,
                evidence_refs TEXT NOT NULL DEFAULT '[]',
                recommended_steps TEXT NOT NULL DEFAULT '[]',
                status TEXT NOT NULL DEFAULT 'open',
                assigned_to TEXT,
                acknowledged_by TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS voice_signals (
                id TEXT PRIMARY KEY,
                district_code TEXT NOT NULL,
                block_code TEXT NOT NULL,
                department_code TEXT NOT NULL,
                language TEXT NOT NULL,
                consent_granted INTEGER NOT NULL DEFAULT 1,
                retention_days INTEGER NOT NULL DEFAULT 30,
                raw_transcript_redacted TEXT NOT NULL,
                corrected_transcript_redacted TEXT NOT NULL,
                extracted_issue TEXT NOT NULL,
                pii_tokens_redacted INTEGER NOT NULL DEFAULT 0,
                data_provenance TEXT NOT NULL DEFAULT 'SYNTHETIC_DEMO',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS service_standards (
                id TEXT PRIMARY KEY,
                department_code TEXT NOT NULL,
                service_type TEXT NOT NULL,
                official_sla_days INTEGER NOT NULL,
                required_procedure TEXT NOT NULL,
                source_document TEXT NOT NULL,
                last_updated TEXT NOT NULL,
                is_outdated INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS resource_allocations (
                id TEXT PRIMARY KEY,
                district_code TEXT NOT NULL,
                department_code TEXT NOT NULL,
                budget_limit_inr REAL NOT NULL,
                technician_pool INTEGER NOT NULL,
                strategy_name TEXT NOT NULL,
                allocations TEXT NOT NULL DEFAULT '[]',
                status TEXT NOT NULL DEFAULT 'proposed',
                approved_by TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS civic_memory (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                district_code TEXT NOT NULL,
                department_code TEXT NOT NULL,
                verified_root_cause TEXT NOT NULL,
                intervention_summary TEXT NOT NULL,
                measured_outcome TEXT NOT NULL,
                applicability_notes TEXT NOT NULL,
                is_contradicted INTEGER NOT NULL DEFAULT 0,
                validated_by TEXT,
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_grievances_block_dept ON grievances(block_code, department_code, submitted_at);
            CREATE INDEX IF NOT EXISTS idx_grievances_dist_dept ON grievances(district_code, department_code);
            CREATE INDEX IF NOT EXISTS idx_signals_block_date ON operational_signals(block_code, recorded_at);
            CREATE INDEX IF NOT EXISTS idx_signals_dist_dept ON operational_signals(district_code, department_code);
            CREATE INDEX IF NOT EXISTS idx_assets_dist_block ON infrastructure_assets(district_code, block_code);
            CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_logs(timestamp);
            """
        )


def log_audit(
    conn: sqlite3.Connection,
    actor_username: str,
    actor_role: str,
    action: str,
    resource_type: str,
    resource_id: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
    ip_address: str = "127.0.0.1",
) -> None:
    conn.execute(
        """
        INSERT INTO audit_logs
            (timestamp, actor_username, actor_role, action, resource_type, resource_id, details, ip_address)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            datetime.now(timezone.utc).isoformat(),
            actor_username,
            actor_role,
            action,
            resource_type,
            resource_id,
            json.dumps(details or {}, ensure_ascii=False),
            ip_address,
        ),
    )


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Spatial distance helper for zero-setup SQLite mode (mirrors PostGIS ST_Distance)."""
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def parse_json_fields(row: Dict[str, Any], fields: List[str]) -> Dict[str, Any]:
    out = dict(row)
    for f in fields:
        if f in out and isinstance(out[f], str):
            try:
                out[f] = json.loads(out[f])
            except Exception:
                pass
    return out
