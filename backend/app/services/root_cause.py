"""Module 1: Civic Root-Cause Graph.

Connects citizen grievance clusters with cross-departmental operational signals,
computes lagged cross-correlation (distinguishing correlation from causation),
surfaces competing hypotheses with supporting/contradicting/missing evidence,
and persists officer Accept / Reject / Amend decisions with full audit logging.
"""

from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import numpy as np

from app.db.database import db_session, log_audit, parse_json_fields


def _compute_signal_grievance_correlation(
    grievance_dates: List[str], signal_dates_by_type: Dict[str, List[str]]
) -> Dict[str, Dict[str, Any]]:
    """Compute daily aligned Pearson correlation at lag 0 and lag 1 (signal precedes grievance)."""
    all_days = sorted({d[:10] for d in grievance_dates} | {d[:10] for ds in signal_dates_by_type.values() for d in ds})
    if len(all_days) < 5:
        return {}

    day_idx = {d: i for i, d in enumerate(all_days)}
    g_series = np.zeros(len(all_days), dtype=float)
    for d in grievance_dates:
        g_series[day_idx[d[:10]]] += 1.0

    results: Dict[str, Dict[str, Any]] = {}
    for sig_type, s_dates in signal_dates_by_type.items():
        s_series = np.zeros(len(all_days), dtype=float)
        for d in s_dates:
            s_series[day_idx[d[:10]]] += 1.0

        r_lag0 = 0.0
        r_lag1 = 0.0
        if np.std(g_series) > 0 and np.std(s_series) > 0:
            r_lag0 = float(np.corrcoef(s_series, g_series)[0, 1])
        if len(all_days) > 6 and np.std(g_series[1:]) > 0 and np.std(s_series[:-1]) > 0:
            r_lag1 = float(np.corrcoef(s_series[:-1], g_series[1:])[0, 1])

        best_r = max(r_lag0, r_lag1)
        results[sig_type] = {
            "event_count": len(s_dates),
            "pearson_r_lag0": round(r_lag0, 3),
            "pearson_r_lag1": round(r_lag1, 3),
            "epistemic_label": (
                "STRONG_TEMPORAL_PRECEDENCE_CORRELATION"
                if best_r >= 0.55
                else "MODERATE_CORRELATION_NOT_PROVEN_CAUSATION"
                if best_r >= 0.25
                else "WEAK_OR_SPURIOUS_CORRELATION"
            ),
        }
    return results


def get_root_cause_graph(
    district_code: str = "BPL",
    block_code: str = "BPL-KLR",
    department_code: str = "PHE",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    with db_session(db_path) as conn:
        loc = conn.execute("SELECT * FROM locations WHERE block_code = ?", (block_code,)).fetchone()
        dept = conn.execute("SELECT * FROM departments WHERE code = ?", (department_code,)).fetchone()
        grievances = conn.execute(
            """
            SELECT id, submitted_at, service_type, is_repeat, sla_violated
            FROM grievances
            WHERE block_code = ? AND department_code = ?
            ORDER BY submitted_at ASC
            """,
            (block_code, department_code),
        ).fetchall()
        signals = conn.execute(
            """
            SELECT id, recorded_at, department_code, asset_id, signal_type, severity, duration_hours, summary
            FROM operational_signals
            WHERE block_code = ?
            ORDER BY recorded_at ASC
            """,
            (block_code,),
        ).fetchall()
        hyps_raw = conn.execute(
            """
            SELECT * FROM root_cause_hypotheses
            WHERE block_code = ? AND (? = 'ALL' OR department_code = ?)
            ORDER BY confidence_score DESC
            """,
            (block_code, department_code, department_code),
        ).fetchall()

    hypotheses = [
        parse_json_fields(
            h, ["supporting_evidence", "contradicting_evidence", "missing_evidence", "investigation_steps"]
        )
        for h in hyps_raw
    ]

    sig_dates_by_type: Dict[str, List[str]] = defaultdict(list)
    for s in signals:
        sig_dates_by_type[s["signal_type"]].append(s["recorded_at"])

    correlations = _compute_signal_grievance_correlation(
        [g["submitted_at"] for g in grievances], sig_dates_by_type
    )

    # Build React Flow compatible directed graph (nodes & edges)
    nodes: List[Dict[str, Any]] = []
    edges: List[Dict[str, Any]] = []

    loc_label = f"{loc['block_name']}, {loc['district_name']}" if loc else block_code
    dept_label = dept["name"] if dept else department_code

    # Column 1: Operational Signals
    y_sig = 40
    for sig_type, corr in correlations.items():
        nid = f"sig_{sig_type}"
        nodes.append(
            {
                "id": nid,
                "type": "signal",
                "position": {"x": 40, "y": y_sig},
                "data": {
                    "label": sig_type.replace("_", " ").title(),
                    "event_count": corr["event_count"],
                    "pearson_r_lag0": corr["pearson_r_lag0"],
                    "pearson_r_lag1": corr["pearson_r_lag1"],
                    "epistemic_label": corr["epistemic_label"],
                },
            }
        )
        y_sig += 120

    # Column 2: Competing Root-Cause Hypotheses
    y_hyp = 40
    for h in hypotheses:
        nid = h["id"]
        nodes.append(
            {
                "id": nid,
                "type": "hypothesis",
                "position": {"x": 360, "y": y_hyp},
                "data": {
                    "label": h["title"],
                    "causal_status": h["causal_status"],
                    "confidence_score": h["confidence_score"],
                    "officer_status": h["officer_status"],
                },
            }
        )
        # Connect signals to hypotheses
        for sig_type, corr in correlations.items():
            if (
                (sig_type in ("pump_downtime", "power_outage", "supply_pressure_drop") and "Pump" in h["title"])
                or (sig_type == "staff_shortage" and "Staffing" in h["title"])
                or (sig_type == "power_outage" and "Transformer" in h["title"])
            ):
                edges.append(
                    {
                        "id": f"e_{sig_type}_{nid}",
                        "source": f"sig_{sig_type}",
                        "target": nid,
                        "label": f"r={max(corr['pearson_r_lag0'], corr['pearson_r_lag1']):.2f} (corr ≠ causation)",
                        "animated": corr["pearson_r_lag0"] >= 0.5 or corr["pearson_r_lag1"] >= 0.5,
                    }
                )
        y_hyp += 150

    # Column 3: Grievance Cluster Node & Location/Department Node
    cluster_node_id = f"cluster_{block_code}_{department_code}"
    nodes.append(
        {
            "id": cluster_node_id,
            "type": "grievance_cluster",
            "position": {"x": 720, "y": 120},
            "data": {
                "label": f"Grievance Cluster ({len(grievances)} tickets)",
                "location": loc_label,
                "department": dept_label,
                "repeat_count": sum(1 for g in grievances if g["is_repeat"]),
                "sla_violations": sum(1 for g in grievances if g["sla_violated"]),
            },
        }
    )

    for h in hypotheses:
        edges.append(
            {
                "id": f"e_{h['id']}_{cluster_node_id}",
                "source": h["id"],
                "target": cluster_node_id,
                "label": f"Conf {int(h['confidence_score']*100)}% ({h['causal_status']})",
                "animated": h["causal_status"] == "STRONG_OPERATIONAL_LINK",
            }
        )

    return {
        "district_code": district_code,
        "block_code": block_code,
        "location_label": loc_label,
        "department_code": department_code,
        "department_name": dept_label,
        "epistemic_warning": (
            "Graph edges reflect observed statistical co-occurrence and operational hypotheses, "
            "NOT proven causation. Human field verification is required before declaring root cause."
        ),
        "signal_correlations": correlations,
        "hypotheses": hypotheses,
        "graph": {"nodes": nodes, "edges": edges},
        "data_provenance": "SYNTHETIC_DEMO",
    }


def review_hypothesis(
    hypothesis_id: str,
    decision: str,
    officer_notes: str,
    amended_title: Optional[str],
    actor_username: str,
    actor_role: str,
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    if decision not in ("accepted", "rejected", "amended"):
        raise ValueError("Decision must be one of: accepted, rejected, amended")

    now_iso = datetime.now(timezone.utc).isoformat()
    with db_session(db_path) as conn:
        existing = conn.execute(
            "SELECT * FROM root_cause_hypotheses WHERE id = ?", (hypothesis_id,)
        ).fetchone()
        if not existing:
            raise KeyError(f"Hypothesis '{hypothesis_id}' not found")

        new_title = amended_title.strip() if (decision == "amended" and amended_title) else existing["title"]
        conn.execute(
            """
            UPDATE root_cause_hypotheses
            SET officer_status = ?, officer_notes = ?, title = ?, reviewed_by = ?, updated_at = ?
            WHERE id = ?
            """,
            (decision, officer_notes, new_title, actor_username, now_iso, hypothesis_id),
        )
        log_audit(
            conn,
            actor_username=actor_username,
            actor_role=actor_role,
            action=f"HYPOTHESIS_{decision.upper()}",
            resource_type="root_cause_hypothesis",
            resource_id=hypothesis_id,
            details={"notes": officer_notes, "amended_title": amended_title},
            ip_address=ip_address,
        )
        updated = conn.execute(
            "SELECT * FROM root_cause_hypotheses WHERE id = ?", (hypothesis_id,)
        ).fetchone()

    return parse_json_fields(
        updated, ["supporting_evidence", "contradicting_evidence", "missing_evidence", "investigation_steps"]
    )
