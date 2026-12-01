"""Features 5, 9 & 11: Smart Resource Allocation, Policy Impact Simulator, and Policy-to-Ground Reality Checker."""

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.db.database import db_session, log_audit


def compute_resource_allocation(
    district_code: str = "ALL",
    department_code: str = "ALL",
    budget_limit_inr: float = 1_500_000.0,
    technician_pool: int = 12,
    strategy: str = "risk_first",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    """Feature 5: Recommend technician, maintenance & backup allocations under budget/capacity constraints."""
    with db_session(db_path) as conn:
        locs = conn.execute(
            "SELECT * FROM locations WHERE (? = 'ALL' OR district_code = ?) AND is_control_area = 0",
            (district_code, district_code),
        ).fetchall()
        g_by_block = {
            r["block_code"]: r["c"]
            for r in conn.execute(
                "SELECT block_code, COUNT(*) AS c FROM grievances WHERE (? = 'ALL' OR department_code = ?) GROUP BY block_code",
                (department_code, department_code),
            ).fetchall()
        }
        s_by_block = {
            r["block_code"]: r["c"]
            for r in conn.execute(
                "SELECT block_code, COUNT(*) AS c FROM operational_signals WHERE (? = 'ALL' OR department_code = ?) GROUP BY block_code",
                (department_code, department_code),
            ).fetchall()
        }
        deg_by_block = {
            r["block_code"]: r["c"]
            for r in conn.execute(
                "SELECT block_code, COUNT(*) AS c FROM infrastructure_assets WHERE health_score < 65 AND (? = 'ALL' OR department_code = ?) GROUP BY block_code",
                (department_code, department_code),
            ).fetchall()
        }

        candidates = []
        for loc in locs:
            b_code = loc["block_code"]
            g_cnt = g_by_block.get(b_code, 0)
            s_cnt = s_by_block.get(b_code, 0)
            degraded = deg_by_block.get(b_code, 0)

            urgency = round(min(100.0, g_cnt * 0.28 + s_cnt * 0.65 + degraded * 15.0), 1)
            unit_cost = 450_000.0 if degraded > 0 else 220_000.0
            techs_needed = 4 if degraded > 0 else 2
            expected_reduction_pct = round(min(68.0, 22.0 + urgency * 0.42), 1)
            candidates.append(
                {
                    "block_code": b_code,
                    "block_name": loc["block_name"],
                    "district_code": loc["district_code"],
                    "urgency_score": urgency,
                    "estimated_cost_inr": unit_cost,
                    "technicians_assigned": techs_needed,
                    "expected_complaint_reduction_pct": expected_reduction_pct,
                    "recommended_action": (
                        "Pump/Feeder Overhaul + Mobile DG Backup"
                        if degraded > 0
                        else "Preventive Maintenance & Field Crew Surge"
                    ),
                    "rationale": f"{g_cnt} grievances, {s_cnt} operational signals, {degraded} degraded assets.",
                }
            )

    if strategy == "cost_efficiency":
        candidates.sort(key=lambda x: x["expected_complaint_reduction_pct"] / max(x["estimated_cost_inr"], 1), reverse=True)
    elif strategy == "balanced":
        candidates.sort(key=lambda x: x["urgency_score"] * 0.6 + x["expected_complaint_reduction_pct"] * 0.4, reverse=True)
    else:
        candidates.sort(key=lambda x: x["urgency_score"], reverse=True)

    selected: List[Dict[str, Any]] = []
    spent = 0.0
    techs_used = 0
    for c in candidates:
        if spent + c["estimated_cost_inr"] <= budget_limit_inr and techs_used + c["technicians_assigned"] <= technician_pool:
            selected.append({**c, "funded": True})
            spent += c["estimated_cost_inr"]
            techs_used += c["technicians_assigned"]
        else:
            selected.append({**c, "funded": False, "skip_reason": "Budget or technician capacity constraint reached"})

    return {
        "strategy": strategy,
        "constraints": {"budget_limit_inr": budget_limit_inr, "technician_pool": technician_pool},
        "utilization": {
            "allocated_inr": spent,
            "remaining_inr": round(budget_limit_inr - spent, 2),
            "technicians_assigned": techs_used,
            "blocks_funded": sum(1 for s in selected if s["funded"]),
        },
        "trade_offs": (
            "Risk-First maximizes peak hotspot relief; Cost-Efficiency spreads smaller preventive crews across more blocks."
        ),
        "allocations": selected,
    }


def approve_resource_allocation(
    district_code: str,
    department_code: str,
    budget_limit_inr: float,
    technician_pool: int,
    strategy: str,
    actor_username: str,
    actor_role: str,
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    import json

    plan = compute_resource_allocation(district_code, department_code, budget_limit_inr, technician_pool, strategy, db_path)
    alloc_id = f"RES-{uuid.uuid4().hex[:6].upper()}"
    now_iso = datetime.now(timezone.utc).isoformat()
    with db_session(db_path) as conn:
        conn.execute(
            """
            INSERT INTO resource_allocations VALUES (?, ?, ?, ?, ?, ?, ?, 'approved', ?, ?)
            """,
            (
                alloc_id, district_code, department_code, budget_limit_inr,
                technician_pool, strategy, json.dumps(plan["allocations"]), actor_username, now_iso,
            ),
        )
        log_audit(conn, actor_username, actor_role, "APPROVE_RESOURCE_PLAN", "resource_allocation", alloc_id, plan["utilization"], ip_address)
    return {"id": alloc_id, "status": "approved", "approved_by": actor_username, **plan}


def simulate_policy_impact(
    department_code: str = "PHE",
    new_sla_days: int = 5,
    staffing_change_pct: float = 15.0,
    budget_change_pct: float = 10.0,
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    """Feature 9: Model hypothetical SLA deadline, staffing, and budget policy changes."""
    with db_session(db_path) as conn:
        if department_code == "ALL":
            avg_sla_row = conn.execute("SELECT AVG(official_sla_days) AS avg_sla FROM service_standards").fetchone()
            current_sla = round(float(avg_sla_row["avg_sla"] or 7.0)) if avg_sla_row else 7
            g_total = conn.execute("SELECT COUNT(*) AS c FROM grievances").fetchone()["c"]
            sla_breaches = conn.execute("SELECT COUNT(*) AS c FROM grievances WHERE sla_violated = 1").fetchone()["c"]
        else:
            std = conn.execute("SELECT * FROM service_standards WHERE department_code = ?", (department_code,)).fetchone()
            if not std:
                raise ValueError(f"Unknown department_code '{department_code}' for policy simulation.")
            current_sla = std["official_sla_days"]
            g_total = conn.execute("SELECT COUNT(*) AS c FROM grievances WHERE department_code = ?", (department_code,)).fetchone()["c"]
            sla_breaches = conn.execute(
                "SELECT COUNT(*) AS c FROM grievances WHERE department_code = ? AND sla_violated = 1",
                (department_code,),
            ).fetchone()["c"]

    current_breach_pct = round((sla_breaches / max(g_total, 1)) * 100, 1)

    # Tighter SLA increases pressure unless staffing/budget offsets it
    sla_pressure = (current_sla - new_sla_days) * 3.5
    capacity_relief = staffing_change_pct * 0.45 + budget_change_pct * 0.25
    projected_breach_pct = round(max(4.0, min(85.0, current_breach_pct + sla_pressure - capacity_relief)), 1)
    capacity_warning = (
        "CAPACITY CONSTRAINT: Tightening SLA without >=15% staffing/budget increase risks higher breach rates."
        if sla_pressure > capacity_relief
        else "Staffing & budget expansion offsets tighter SLA target in simulation."
    )

    return {
        "disclaimer": "HYPOTHETICAL POLICY SIMULATION: Estimates depend on staffing productivity assumptions.",
        "department_code": department_code,
        "baseline": {"official_sla_days": current_sla, "observed_sla_breach_pct": current_breach_pct, "total_grievances": g_total},
        "proposed_policy": {"new_sla_days": new_sla_days, "staffing_change_pct": staffing_change_pct, "budget_change_pct": budget_change_pct},
        "projected": {
            "projected_sla_breach_pct": projected_breach_pct,
            "net_breach_change_pct": round(projected_breach_pct - current_breach_pct, 1),
            "capacity_status": "OVERLOADED" if sla_pressure > capacity_relief else "FEASIBLE",
            "capacity_warning": capacity_warning,
        },
        "assumptions": [
            "Assumes linear field-crew throughput gain per +10% staffing.",
            "Does not account for external 33kV grid outages unless cross-department coordination is funded.",
        ],
    }


def check_policy_reality(
    department_code: str = "ALL", db_path: Optional[str] = None
) -> Dict[str, Any]:
    """Feature 11: Compare official service standards against observed delivery & SLA deviations."""
    with db_session(db_path) as conn:
        stds = conn.execute(
            "SELECT * FROM service_standards WHERE (? = 'ALL' OR department_code = ?)",
            (department_code, department_code),
        ).fetchall()
        dept_stats = {
            r["department_code"]: r
            for r in conn.execute(
                "SELECT department_code, COUNT(*) AS total, COALESCE(SUM(sla_violated), 0) AS breaches FROM grievances GROUP BY department_code"
            ).fetchall()
        }

        reports = []
        for s in stds:
            dept = s["department_code"]
            stat = dept_stats.get(dept, {"total": 0, "breaches": 0})
            total = stat["total"]
            breaches = stat["breaches"]
            compliance_pct = round(100.0 - (breaches / max(total, 1)) * 100.0, 1)
            reports.append(
                {
                    "standard_id": s["id"],
                    "department_code": dept,
                    "service_type": s["service_type"],
                    "official_sla_days": s["official_sla_days"],
                    "required_procedure": s["required_procedure"],
                    "source_document": s["source_document"],
                    "last_updated": s["last_updated"],
                    "is_outdated_policy": bool(s["is_outdated"]),
                    "observed_grievances": total,
                    "observed_sla_breaches": breaches,
                    "observed_compliance_pct": compliance_pct,
                    "deviation_tier": "SYSTEMIC_DEVIATION" if compliance_pct < 75 else "MODERATE_GAP" if compliance_pct < 90 else "COMPLIANT",
                }
            )

    return {
        "department_code": department_code,
        "standards_checked": len(reports),
        "compliance_reports": reports,
    }
