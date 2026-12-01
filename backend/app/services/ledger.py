"""Module 6: Intervention Impact Ledger.

Tracks proposed, officer-approved, in-progress, and verified preventive interventions.
Compares pre-intervention vs. post-intervention outcomes against matched control areas
using Difference-in-Differences (DiD) logic, maintains full audit history, and supports
interactive observation ingestion and officer feedback.
"""

import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.db.database import db_session, log_audit, parse_json_fields


def _evaluate_did_verdict(
    pre: Dict[str, Any],
    post: Dict[str, Any],
    ctrl_pre: Dict[str, Any],
    ctrl_post: Dict[str, Any],
) -> Dict[str, Any]:
    """Compute Difference-in-Differences (DiD) outcome verdict."""
    t_pre = float(pre.get("avg_daily_grievances", 0.0))
    t_post = float(post.get("avg_daily_grievances", 0.0))
    c_pre = float(ctrl_pre.get("avg_daily_grievances", 0.0))
    c_post = float(ctrl_post.get("avg_daily_grievances", 0.0))

    treated_delta = t_post - t_pre
    control_delta = c_post - c_pre
    did_effect = treated_delta - control_delta  # negative means complaints fell relative to control
    pct_change = round((treated_delta / max(0.1, t_pre)) * 100.0, 1)

    outage_pre = float(pre.get("avg_outage_hours", 0.0))
    outage_post = float(post.get("avg_outage_hours", 0.0))
    outage_delta = round(outage_post - outage_pre, 2)

    if outage_delta > 0.5:
        verdict = "UNEXPECTED_NEGATIVE_OUTCOME"
        explanation = (
            f"Warning: Operational outages worsened by {outage_delta:+.1f}h/day despite complaint change "
            f"({pct_change:+.1f}%, DiD={did_effect:+.2f}/day). Verify access barriers or asset relapse."
        )
    elif did_effect <= -1.5 and pct_change <= -25.0:
        verdict = "MEASURABLE_IMPROVEMENT"
        explanation = (
            f"Daily grievances dropped by {abs(pct_change)}% ({t_pre:.1f} -> {t_post:.1f}/day), "
            f"outperforming matched control area by {abs(did_effect):.2f} complaints/day (DiD). "
            f"Operational downtime changed by {outage_delta:+.1f}h/day."
        )
    elif abs(did_effect) < 0.8:
        verdict = "NO_MEASURABLE_IMPACT"
        explanation = (
            f"Observed grievance shift ({t_pre:.1f} -> {t_post:.1f}/day) did not diverge meaningfully "
            f"from matched control area (DiD={did_effect:+.2f}/day). Re-inspect root-cause hypotheses."
        )
    else:
        verdict = "REQUIRES_FURTHER_INVESTIGATION"
        explanation = (
            f"Mixed or partial outcome observed (DiD={did_effect:+.2f}/day, {pct_change:+.1f}% change). "
            f"Additional field telemetry and longer observation window needed."
        )

    return {
        "verdict": verdict,
        "treated_delta_daily_grievances": round(treated_delta, 2),
        "control_delta_daily_grievances": round(control_delta, 2),
        "did_net_effect_daily_grievances": round(did_effect, 2),
        "treated_pct_change": pct_change,
        "outage_hours_delta": outage_delta,
        "explanation": explanation,
    }


def list_interventions(
    district_code: Optional[str] = None,
    department_code: Optional[str] = None,
    db_path: Optional[str] = None,
) -> List[Dict[str, Any]]:
    with db_session(db_path) as conn:
        clauses = ["1=1"]
        params: List[Any] = []
        if district_code and district_code != "ALL":
            clauses.append("district_code = ?")
            params.append(district_code)
        if department_code and department_code != "ALL":
            clauses.append("department_code = ?")
            params.append(department_code)

        rows = conn.execute(
            f"SELECT * FROM intervention_ledger WHERE {' AND '.join(clauses)} ORDER BY updated_at DESC",
            params,
        ).fetchall()

    items = []
    for r in rows:
        parsed = parse_json_fields(
            r, ["pre_metrics", "post_metrics", "control_pre_metrics", "control_post_metrics"]
        )
        if parsed["post_metrics"]:
            parsed["did_evaluation"] = _evaluate_did_verdict(
                parsed["pre_metrics"],
                parsed["post_metrics"],
                parsed["control_pre_metrics"],
                parsed["control_post_metrics"],
            )
        else:
            parsed["did_evaluation"] = None
        items.append(parsed)
    return items


def approve_intervention(
    intervention_id: str,
    approve: bool,
    notes: str,
    actor_username: str,
    actor_role: str,
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    now_iso = datetime.now(timezone.utc).isoformat()
    new_status = "approved" if approve else "rejected"
    verdict = "PENDING_OBSERVATION" if approve else "REJECTED_BY_OFFICER"

    with db_session(db_path) as conn:
        existing = conn.execute("SELECT * FROM intervention_ledger WHERE id = ?", (intervention_id,)).fetchone()
        if not existing:
            raise KeyError(f"Intervention '{intervention_id}' not found")
        if existing["status"] == "verified":
            raise ValueError("Verified interventions cannot be re-approved or rejected.")

        conn.execute(
            """
            UPDATE intervention_ledger
            SET status = ?, approved_by = ?, approved_at = ?, outcome_verdict = ?,
                officer_feedback = ?, updated_at = ?
            WHERE id = ?
            """,
            (new_status, actor_username, now_iso, verdict, notes, now_iso, intervention_id),
        )
        log_audit(
            conn,
            actor_username=actor_username,
            actor_role=actor_role,
            action=f"INTERVENTION_{new_status.upper()}",
            resource_type="intervention_ledger",
            resource_id=intervention_id,
            details={"notes": notes, "human_approved": approve},
            ip_address=ip_address,
        )
        updated = conn.execute("SELECT * FROM intervention_ledger WHERE id = ?", (intervention_id,)).fetchone()

    return parse_json_fields(
        updated, ["pre_metrics", "post_metrics", "control_pre_metrics", "control_post_metrics"]
    )


def record_post_observation(
    intervention_id: str,
    observation_mode: str,
    custom_post_metrics: Optional[Dict[str, float]],
    actor_username: str,
    actor_role: str,
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    """Record post-intervention observation data (real or simulated demo outcome) and compute DiD verdict."""
    now_iso = datetime.now(timezone.utc).isoformat()
    with db_session(db_path) as conn:
        existing = conn.execute("SELECT * FROM intervention_ledger WHERE id = ?", (intervention_id,)).fetchone()
        if not existing:
            raise KeyError(f"Intervention '{intervention_id}' not found")
        existing = parse_json_fields(existing, ["pre_metrics", "control_pre_metrics"])

        if existing["status"] not in ("approved", "in_progress", "observing", "verified"):
            raise ValueError("Intervention must be approved by an authorized officer before recording outcome observations.")

        pre = existing["pre_metrics"]
        c_pre = existing["control_pre_metrics"] or {"avg_daily_grievances": 1.5, "repeat_rate_pct": 6.0, "sla_breach_pct": 5.0, "avg_outage_hours": 0.4}

        if observation_mode == "custom":
            if not custom_post_metrics:
                raise ValueError("custom_post_metrics is required when observation_mode is 'custom'.")
            post = custom_post_metrics
        elif custom_post_metrics:
            post = custom_post_metrics
        elif observation_mode == "simulated_success":
            post = {
                "avg_daily_grievances": round(max(0.8, float(pre.get("avg_daily_grievances", 6.0)) * 0.31), 2),
                "repeat_rate_pct": round(max(4.0, float(pre.get("repeat_rate_pct", 35.0)) * 0.28), 1),
                "sla_breach_pct": round(max(3.0, float(pre.get("sla_breach_pct", 40.0)) * 0.25), 1),
                "avg_outage_hours": round(max(0.4, float(pre.get("avg_outage_hours", 5.5)) * 0.18), 2),
                "data_provenance": "SYNTHETIC_DEMO_POST_OBSERVATION",
            }
        elif observation_mode == "simulated_no_impact":
            post = {
                "avg_daily_grievances": round(float(pre.get("avg_daily_grievances", 6.0)) * 0.96, 2),
                "repeat_rate_pct": round(float(pre.get("repeat_rate_pct", 35.0)) * 0.94, 1),
                "sla_breach_pct": round(float(pre.get("sla_breach_pct", 40.0)) * 0.95, 1),
                "avg_outage_hours": round(float(pre.get("avg_outage_hours", 5.5)) * 0.92, 2),
                "data_provenance": "SYNTHETIC_DEMO_POST_OBSERVATION",
            }
        else:
            post = {
                "avg_daily_grievances": round(float(pre.get("avg_daily_grievances", 6.0)) * 0.78, 2),
                "repeat_rate_pct": round(float(pre.get("repeat_rate_pct", 35.0)) * 0.80, 1),
                "sla_breach_pct": round(float(pre.get("sla_breach_pct", 40.0)) * 0.82, 1),
                "avg_outage_hours": round(float(pre.get("avg_outage_hours", 5.5)) * 0.65, 2),
                "data_provenance": "SYNTHETIC_DEMO_POST_OBSERVATION",
            }

        c_post = {
            "avg_daily_grievances": round(float(c_pre.get("avg_daily_grievances", 1.5)) * 1.03, 2),
            "repeat_rate_pct": round(float(c_pre.get("repeat_rate_pct", 6.0)), 1),
            "sla_breach_pct": round(float(c_pre.get("sla_breach_pct", 5.0)), 1),
            "avg_outage_hours": round(float(c_pre.get("avg_outage_hours", 0.4)), 2),
        }

        did_eval = _evaluate_did_verdict(pre, post, c_pre, c_post)

        conn.execute(
            """
            UPDATE intervention_ledger
            SET status = 'verified', post_metrics = ?, control_post_metrics = ?,
                outcome_verdict = ?, updated_at = ?
            WHERE id = ?
            """,
            (json.dumps(post), json.dumps(c_post), did_eval["verdict"], now_iso, intervention_id),
        )
        log_audit(
            conn,
            actor_username=actor_username,
            actor_role=actor_role,
            action="RECORD_POST_OBSERVATION",
            resource_type="intervention_ledger",
            resource_id=intervention_id,
            details={"mode": observation_mode, "verdict": did_eval["verdict"], "did_net_effect": did_eval["did_net_effect_daily_grievances"]},
            ip_address=ip_address,
        )
        updated = conn.execute("SELECT * FROM intervention_ledger WHERE id = ?", (intervention_id,)).fetchone()

    out = parse_json_fields(
        updated, ["pre_metrics", "post_metrics", "control_pre_metrics", "control_post_metrics"]
    )
    out["did_evaluation"] = did_eval
    return out


def add_officer_feedback(
    intervention_id: str,
    feedback: str,
    actor_username: str,
    actor_role: str,
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    now_iso = datetime.now(timezone.utc).isoformat()
    with db_session(db_path) as conn:
        existing = conn.execute("SELECT * FROM intervention_ledger WHERE id = ?", (intervention_id,)).fetchone()
        if not existing:
            raise KeyError(f"Intervention '{intervention_id}' not found")
        conn.execute(
            "UPDATE intervention_ledger SET officer_feedback = ?, updated_at = ? WHERE id = ?",
            (feedback, now_iso, intervention_id),
        )
        log_audit(
            conn,
            actor_username=actor_username,
            actor_role=actor_role,
            action="INTERVENTION_FEEDBACK",
            resource_type="intervention_ledger",
            resource_id=intervention_id,
            details={"feedback": feedback},
            ip_address=ip_address,
        )
        updated = conn.execute("SELECT * FROM intervention_ledger WHERE id = ?", (intervention_id,)).fetchone()

    return parse_json_fields(
        updated, ["pre_metrics", "post_metrics", "control_pre_metrics", "control_post_metrics"]
    )
