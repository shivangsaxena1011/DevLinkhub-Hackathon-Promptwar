"""CSV Import & Data Validation service with automatic PII redaction and provenance tagging."""

import csv
import io
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.core.pii import redact_pii
from app.db.database import db_session, log_audit

REQUIRED_GRIEVANCE_COLS = {"submitted_at", "district_code", "block_code", "department_code", "service_type", "text"}
REQUIRED_SIGNAL_COLS = {"recorded_at", "district_code", "block_code", "department_code", "signal_type", "severity", "summary"}


def _parse_iso_timestamp(raw_val: Optional[str]) -> str:
    txt = (raw_val or "").strip()
    if not txt:
        return datetime.now(timezone.utc).isoformat()
    datetime.fromisoformat(txt.replace("Z", "+00:00"))
    return txt


def ingest_csv_data(
    dataset_type: str,
    csv_content: str,
    provenance_label: str,
    actor_username: str,
    actor_role: str,
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    if dataset_type not in ("grievances", "operational_signals"):
        raise ValueError("dataset_type must be 'grievances' or 'operational_signals'")

    reader = csv.DictReader(io.StringIO(csv_content.strip()))
    if not reader.fieldnames:
        raise ValueError("CSV file is empty or missing headers")

    headers = {h.strip() for h in reader.fieldnames if h}
    required = REQUIRED_GRIEVANCE_COLS if dataset_type == "grievances" else REQUIRED_SIGNAL_COLS
    missing = sorted(required - headers)
    if missing:
        raise ValueError(f"Missing required CSV columns: {', '.join(missing)}")

    inserted = 0
    errors: List[Dict[str, Any]] = []
    pii_redacted_total = 0

    with db_session(db_path) as conn:
        valid_blocks = {r["block_code"] for r in conn.execute("SELECT block_code FROM locations").fetchall()}
        valid_depts = {r["code"] for r in conn.execute("SELECT code FROM departments").fetchall()}

        for row_num, row in enumerate(reader, start=2):
            if row_num > 2002:
                errors.append({"row": row_num, "error": "Row limit (2000) exceeded; remaining rows skipped."})
                break

            bcode = (row.get("block_code") or "").strip()
            dcode = (row.get("department_code") or "").strip()
            if bcode not in valid_blocks:
                errors.append({"row": row_num, "error": f"Unknown block_code '{bcode}'"})
                continue
            if dcode not in valid_depts:
                errors.append({"row": row_num, "error": f"Unknown department_code '{dcode}'"})
                continue

            if dataset_type == "grievances":
                raw_txt = (row.get("text") or "").strip()
                if not raw_txt:
                    errors.append({"row": row_num, "error": "Empty grievance text"})
                    continue
                try:
                    submitted_at = _parse_iso_timestamp(row.get("submitted_at"))
                except ValueError:
                    errors.append({"row": row_num, "error": "Invalid submitted_at timestamp"})
                    continue
                redacted, pii_n = redact_pii(raw_txt)
                pii_redacted_total += pii_n
                lang = (row.get("language") or "en").strip().lower()
                if lang not in ("hi", "en", "mixed"):
                    lang = "mixed"
                gid = f"GRV-IMP-{uuid.uuid4().hex[:6].upper()}"
                conn.execute(
                    """
                    INSERT INTO grievances VALUES
                    (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)
                    """,
                    (
                        gid,
                        (row.get("external_ref") or gid).strip(),
                        submitted_at,
                        (row.get("district_code") or bcode.split("-")[0]).strip(),
                        bcode,
                        dcode,
                        (row.get("service_type") or "general_service").strip(),
                        lang,
                        redacted,
                        pii_n,
                        (row.get("status") or "open").strip(),
                        1 if str(row.get("is_repeat", "0")).lower() in ("1", "true", "yes") else 0,
                        1 if str(row.get("is_reopened", "0")).lower() in ("1", "true", "yes") else 0,
                        1 if str(row.get("sla_violated", "0")).lower() in ("1", "true", "yes") else 0,
                        provenance_label or "UPLOADED_CSV",
                    ),
                )
                inserted += 1
            else:
                try:
                    recorded_at = _parse_iso_timestamp(row.get("recorded_at"))
                    sev_raw = (row.get("severity") or "0.5").strip() or "0.5"
                    sev = float(sev_raw)
                    if not (0.0 <= sev <= 1.0):
                        raise ValueError("severity must be between 0 and 1")
                    dur = float((row.get("duration_hours") or "0.0").strip() or "0.0")
                    if dur < 0.0:
                        raise ValueError("duration_hours cannot be negative")
                    metric_raw = (row.get("metric_value") or "").strip()
                    metric_val = float(metric_raw) if metric_raw else None
                except (ValueError, TypeError) as exc:
                    errors.append({"row": row_num, "error": str(exc)})
                    continue
                sid = f"SIG-IMP-{uuid.uuid4().hex[:6].upper()}"
                conn.execute(
                    """
                    INSERT INTO operational_signals VALUES
                    (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        sid,
                        recorded_at,
                        (row.get("district_code") or bcode.split("-")[0]).strip(),
                        bcode,
                        dcode,
                        (row.get("asset_id") or None),
                        (row.get("signal_type") or "operational_event").strip(),
                        sev,
                        dur,
                        metric_val,
                        (row.get("metric_unit") or None),
                        (row.get("summary") or "").strip(),
                        provenance_label or "UPLOADED_CSV",
                    ),
                )
                inserted += 1

        log_audit(
            conn,
            actor_username=actor_username,
            actor_role=actor_role,
            action="CSV_IMPORT",
            resource_type=dataset_type,
            resource_id=provenance_label,
            details={"inserted": inserted, "rejected_rows": len(errors), "pii_redacted_tokens": pii_redacted_total},
            ip_address=ip_address,
        )

    return {
        "dataset_type": dataset_type,
        "provenance_label": provenance_label or "UPLOADED_CSV",
        "rows_inserted": inserted,
        "rows_rejected": len(errors),
        "pii_tokens_redacted": pii_redacted_total,
        "validation_errors": errors[:20],
    }
