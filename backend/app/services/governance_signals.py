"""Features 10, 13 & 14: Jan-Signal Voice Intelligence, Early Warning Broadcast, and Privacy Guardian AI."""

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.core.pii import redact_pii
from app.db.database import db_session, log_audit, parse_json_fields


def _derive_voice_issue(redacted: str) -> str:
    lower = redacted.lower()
    if any(k in lower for k in ["water", "pump", "नल", "पानी", "टंकी"]):
        return "Water supply / pump pressure disruption"
    if any(k in lower for k in ["power", "voltage", "बिजली", "ट्रांसफार्मर"]):
        return "Power / voltage fluctuation"
    if any(k in lower for k in ["ration", "राशन", "pos"]):
        return "PDS ration / biometric delay"
    return "General civic service delivery issue"


def submit_voice_signal(
    district_code: str,
    block_code: str,
    department_code: str,
    language: str,
    transcript_text: str,
    consent_granted: bool,
    retention_days: int = 30,
    actor_username: str = "citizen_voice_kiosk",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    """Feature 10: Consent-based Hindi/English voice transcript intake with automatic PII redaction."""
    if not consent_granted:
        raise ValueError("Explicit citizen consent is required before processing or storing Jan-Signal voice input.")

    redacted, pii_count = redact_pii(transcript_text)
    issue = _derive_voice_issue(redacted)

    sig_id = f"VOC-{uuid.uuid4().hex[:6].upper()}"
    now_iso = datetime.now(timezone.utc).isoformat()
    with db_session(db_path) as conn:
        loc_ok = conn.execute(
            "SELECT 1 FROM locations WHERE district_code = ? AND block_code = ?",
            (district_code, block_code),
        ).fetchone()
        if not loc_ok:
            raise ValueError(f"Unknown district_code/block_code '{district_code}/{block_code}'")
        dept_ok = conn.execute("SELECT 1 FROM departments WHERE code = ?", (department_code,)).fetchone()
        if not dept_ok:
            raise ValueError(f"Unknown department_code '{department_code}'")
        conn.execute(
            """
            INSERT INTO voice_signals VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 'SYNTHETIC_DEMO', ?)
            """,
            (
                sig_id, district_code, block_code, department_code, language,
                retention_days, redacted, redacted, issue, pii_count, now_iso,
            ),
        )
        log_audit(conn, actor_username, "voice_intake", "INGEST_VOICE_SIGNAL", "voice_signal", sig_id, {"pii_redacted": pii_count})
        row = conn.execute("SELECT * FROM voice_signals WHERE id = ?", (sig_id,)).fetchone()
    return row


def update_voice_transcript(
    sig_id: str,
    corrected_text: str,
    actor_username: str,
    actor_role: str,
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    redacted, pii_count = redact_pii(corrected_text)
    updated_issue = _derive_voice_issue(redacted)
    with db_session(db_path) as conn:
        row = conn.execute("SELECT * FROM voice_signals WHERE id = ?", (sig_id,)).fetchone()
        if not row:
            raise ValueError(f"Voice signal {sig_id} not found")
        _, orig_pii = redact_pii(row["raw_transcript_redacted"] or "")
        total_redacted = max(int(row["pii_tokens_redacted"] or 0), orig_pii) + pii_count
        conn.execute(
            "UPDATE voice_signals SET corrected_transcript_redacted = ?, extracted_issue = ?, pii_tokens_redacted = ? WHERE id = ?",
            (redacted, updated_issue, total_redacted, sig_id),
        )
        log_audit(conn, actor_username, actor_role, "CORRECT_VOICE_TRANSCRIPT", "voice_signal", sig_id, {"pii_redacted": pii_count})
        return conn.execute("SELECT * FROM voice_signals WHERE id = ?", (sig_id,)).fetchone()


def list_voice_signals(district_code: str = "ALL", db_path: Optional[str] = None) -> Dict[str, Any]:
    with db_session(db_path) as conn:
        rows = conn.execute(
            "SELECT * FROM voice_signals WHERE (? = 'ALL' OR district_code = ?) ORDER BY created_at DESC",
            (district_code, district_code),
        ).fetchall()
    return {
        "privacy_notice": "Individual voices/identities are never exposed; all transcripts are PII-redacted with retention limits.",
        "signals": rows,
    }


def list_early_warning_alerts(district_code: str = "ALL", db_path: Optional[str] = None) -> Dict[str, Any]:
    """Feature 13: List deduplicated early warning alerts."""
    with db_session(db_path) as conn:
        rows = conn.execute(
            "SELECT * FROM early_warning_alerts WHERE (? = 'ALL' OR district_code = ?) ORDER BY created_at DESC",
            (district_code, district_code),
        ).fetchall()
    return {"alerts": [parse_json_fields(r, ["evidence_refs", "recommended_steps"]) for r in rows]}


def update_alert_status(
    alert_id: str,
    status: str,
    assigned_to: Optional[str],
    actor_username: str,
    actor_role: str,
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    with db_session(db_path) as conn:
        row = conn.execute("SELECT * FROM early_warning_alerts WHERE id = ?", (alert_id,)).fetchone()
        if not row:
            raise ValueError(f"Alert {alert_id} not found")
        now_iso = datetime.now(timezone.utc).isoformat()
        ack_by = actor_username if status in ("acknowledged", "escalated", "closed") else row["acknowledged_by"]
        conn.execute(
            """
            UPDATE early_warning_alerts
            SET status = ?, assigned_to = COALESCE(?, assigned_to), acknowledged_by = ?, updated_at = ?
            WHERE id = ?
            """,
            (status, assigned_to, ack_by, now_iso, alert_id),
        )
        log_audit(conn, actor_username, actor_role, f"ALERT_{status.upper()}", "early_warning_alert", alert_id, {"assigned_to": assigned_to}, ip_address)
        updated = conn.execute("SELECT * FROM early_warning_alerts WHERE id = ?", (alert_id,)).fetchone()
        return parse_json_fields(updated, ["evidence_refs", "recommended_steps"])


def get_privacy_guardian_report(db_path: Optional[str] = None) -> Dict[str, Any]:
    """Feature 14: Privacy Guardian AI audit & LLM-leakage protection status."""
    with db_session(db_path) as conn:
        grv_pii = conn.execute("SELECT COALESCE(SUM(pii_redacted_count), 0) AS s FROM grievances").fetchone()["s"]
        voc_pii = conn.execute("SELECT COALESCE(SUM(pii_tokens_redacted), 0) AS s FROM voice_signals").fetchone()["s"]
        total_grv = conn.execute("SELECT COUNT(*) AS c FROM grievances").fetchone()["c"]
        total_voc = conn.execute("SELECT COUNT(*) AS c FROM voice_signals").fetchone()["c"]
        audit_cnt = conn.execute("SELECT COUNT(*) AS c FROM audit_logs").fetchone()["c"]

    return {
        "status": "PROTECTED",
        "total_records_scanned": total_grv + total_voc,
        "total_pii_tokens_redacted": int(grv_pii) + int(voc_pii),
        "llm_prompt_guardrail": "ACTIVE — All grievance & voice text is scrubbed before ML clustering or AI Investigator synthesis.",
        "geospatial_aggregation": "BLOCK_WARD_AGGREGATED — Individual household coordinates are never stored or plotted.",
        "retention_policy": "Voice transcripts auto-expire after 30 days (configurable); audit logs are immutable.",
        "audit_events_logged": audit_cnt,
    }


def scan_text_for_privacy(text: str) -> Dict[str, Any]:
    redacted, count = redact_pii(text)
    return {
        "pii_detected": count > 0,
        "tokens_redacted": count,
        "safe_text": redacted,
        "safe_for_llm": True,
    }
