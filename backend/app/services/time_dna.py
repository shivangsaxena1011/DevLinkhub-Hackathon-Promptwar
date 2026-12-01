"""Features 3, 6 & 15: Grievance Time Machine, Failure DNA, and Civic Learning Memory."""

from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import numpy as np

from app.db.database import db_session, log_audit, parse_json_fields
from app.services.forecasting import forecast_complaint_debt


def get_time_machine_view(
    district_code: str = "BPL",
    block_code: str = "BPL-KLR",
    department_code: str = "PHE",
    split_days: int = 15,
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    """Feature 3: Historical timeline, Period A vs Period B comparison, playback frames, and forecast."""
    with db_session(db_path) as conn:
        grievances = conn.execute(
            """
            SELECT submitted_at, is_repeat, sla_violated, service_type
            FROM grievances
            WHERE block_code = ? AND department_code = ?
            ORDER BY submitted_at ASC
            """,
            (block_code, department_code),
        ).fetchall()
        signals = conn.execute(
            """
            SELECT recorded_at, signal_type, severity, duration_hours
            FROM operational_signals
            WHERE block_code = ?
            ORDER BY recorded_at ASC
            """,
            (block_code,),
        ).fetchall()
        hyps = conn.execute(
            """
            SELECT id, title, confidence_score, officer_status
            FROM root_cause_hypotheses
            WHERE block_code = ? AND (? = 'ALL' OR department_code = ?)
            """,
            (block_code, department_code, department_code),
        ).fetchall()

    daily_g = defaultdict(int)
    daily_sla = defaultdict(int)
    daily_sig = defaultdict(int)
    for g in grievances:
        d = g["submitted_at"][:10]
        daily_g[d] += 1
        daily_sla[d] += int(g["sla_violated"] or 0)
    for s in signals:
        daily_sig[s["recorded_at"][:10]] += 1

    all_days = sorted(set(daily_g.keys()) | set(daily_sig.keys()))
    timeline = [
        {
            "date": d,
            "grievances": daily_g[d],
            "sla_violations": daily_sla[d],
            "signals": daily_sig[d],
        }
        for d in all_days
    ]

    mid = max(1, min(len(timeline) - 1, len(timeline) - split_days)) if len(timeline) > 1 else len(timeline)
    period_a = timeline[:mid]
    period_b = timeline[mid:]
    avg_a = round(float(np.mean([p["grievances"] for p in period_a])) if period_a else 0.0, 2)
    avg_b = round(float(np.mean([p["grievances"] for p in period_b])) if period_b else 0.0, 2)
    sig_a = sum(p["signals"] for p in period_a)
    sig_b = sum(p["signals"] for p in period_b)

    forecast = forecast_complaint_debt(district_code, block_code, department_code, horizon_days=14, db_path=db_path)

    return {
        "district_code": district_code,
        "block_code": block_code,
        "department_code": department_code,
        "timeline": timeline,
        "period_comparison": {
            "baseline_period": f"{period_a[0]['date']} to {period_a[-1]['date']}" if period_a else "N/A",
            "recent_period": f"{period_b[0]['date']} to {period_b[-1]['date']}" if period_b else "N/A",
            "baseline_avg_daily_grievances": avg_a,
            "recent_avg_daily_grievances": avg_b,
            "pct_change": round(((avg_b - avg_a) / max(avg_a, 0.1)) * 100, 1),
            "baseline_signals": sig_a,
            "recent_signals": sig_b,
        },
        "historical_hypotheses": hyps,
        "projected_forecast": forecast["forecast"][:7],
        "data_quality": forecast["data_quality"],
    }


def match_failure_dna(
    district_code: str = "BPL",
    block_code: str = "BPL-KLR",
    department_code: str = "PHE",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    """Feature 6: Compute Failure DNA fingerprint for active block and match against historical signatures."""
    with db_session(db_path) as conn:
        g_rows = conn.execute(
            "SELECT is_repeat, sla_violated FROM grievances WHERE block_code = ? AND department_code = ?",
            (block_code, department_code),
        ).fetchall()
        s_rows = conn.execute(
            "SELECT signal_type, duration_hours FROM operational_signals WHERE block_code = ?",
            (block_code,),
        ).fetchall()
        sigs_raw = conn.execute("SELECT * FROM failure_signatures").fetchall()

    total_g = max(len(g_rows), 1)
    repeat_norm = min(1.0, sum(int(g["is_repeat"] or 0) for g in g_rows) / total_g * 2.0)
    sla_norm = min(1.0, sum(int(g["sla_violated"] or 0) for g in g_rows) / total_g * 2.0)
    outage_hrs = sum(float(s["duration_hours"] or 0) for s in s_rows)
    outage_norm = min(1.0, outage_hrs / 250.0)
    maint_norm = 0.9 if any("maintenance" in (s["signal_type"] or "") for s in s_rows) else 0.35
    power_norm = 0.88 if any("power" in (s["signal_type"] or "") for s in s_rows) else 0.3

    cur_vec = np.array([outage_norm, repeat_norm, sla_norm, maint_norm, power_norm], dtype=float)
    matches = []
    for row in sigs_raw:
        parsed = parse_json_fields(row, ["feature_vector", "matching_features", "district_examples"])
        fv = parsed["feature_vector"]
        ref_vec = np.array(
            [
                fv.get("outage_hours_norm", 0.5),
                fv.get("repeat_rate_norm", 0.5),
                fv.get("sla_breach_norm", 0.5),
                fv.get("maintenance_overdue_norm", 0.5),
                fv.get("power_coupling_norm", 0.5),
            ],
            dtype=float,
        )
        denom = float(np.linalg.norm(cur_vec) * np.linalg.norm(ref_vec)) or 1.0
        sim = round(float(np.dot(cur_vec, ref_vec) / denom), 3)
        matches.append({**parsed, "similarity_score": sim})

    matches.sort(key=lambda m: m["similarity_score"], reverse=True)
    return {
        "block_code": block_code,
        "department_code": department_code,
        "current_fingerprint": {
            "outage_hours_norm": round(outage_norm, 2),
            "repeat_rate_norm": round(repeat_norm, 2),
            "sla_breach_norm": round(sla_norm, 2),
            "maintenance_overdue_norm": round(maint_norm, 2),
            "power_coupling_norm": round(power_norm, 2),
        },
        "matched_signatures": matches,
    }


def review_failure_dna(
    sig_id: str,
    decision: str,
    actor_username: str,
    actor_role: str,
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    with db_session(db_path) as conn:
        row = conn.execute("SELECT * FROM failure_signatures WHERE id = ?", (sig_id,)).fetchone()
        if not row:
            raise ValueError(f"Signature {sig_id} not found")
        now_iso = datetime.now(timezone.utc).isoformat()
        conn.execute(
            "UPDATE failure_signatures SET officer_status = ?, updated_at = ? WHERE id = ?",
            (decision, now_iso, sig_id),
        )
        log_audit(conn, actor_username, actor_role, f"DNA_{decision.upper()}", "failure_signature", sig_id, {}, ip_address)
        updated = conn.execute("SELECT * FROM failure_signatures WHERE id = ?", (sig_id,)).fetchone()
        return parse_json_fields(updated, ["feature_vector", "matching_features", "district_examples"])


def query_civic_memory(
    query: str = "", department_code: str = "ALL", db_path: Optional[str] = None
) -> Dict[str, Any]:
    """Feature 15: Retrieve verified institutional knowledge & precedents."""
    with db_session(db_path) as conn:
        rows = conn.execute(
            """
            SELECT * FROM civic_memory
            WHERE (? = 'ALL' OR department_code = ?)
            ORDER BY created_at DESC
            """,
            (department_code, department_code),
        ).fetchall()
    q_low = query.strip().lower()
    if q_low:
        rows = [
            r for r in rows
            if q_low in (r["title"] + " " + r["verified_root_cause"] + " " + r["intervention_summary"]).lower()
        ]
    return {"query": query, "memories": rows}


def validate_civic_memory(
    mem_id: str,
    is_contradicted: bool,
    actor_username: str,
    actor_role: str,
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    with db_session(db_path) as conn:
        row = conn.execute("SELECT * FROM civic_memory WHERE id = ?", (mem_id,)).fetchone()
        if not row:
            raise ValueError(f"Memory {mem_id} not found")
        conn.execute(
            "UPDATE civic_memory SET is_contradicted = ?, validated_by = ? WHERE id = ?",
            (1 if is_contradicted else 0, actor_username, mem_id),
        )
        log_audit(
            conn, actor_username, actor_role, "VALIDATE_CIVIC_MEMORY",
            "civic_memory", mem_id, {"is_contradicted": is_contradicted}, ip_address,
        )
        return conn.execute("SELECT * FROM civic_memory WHERE id = ?", (mem_id,)).fetchone()
