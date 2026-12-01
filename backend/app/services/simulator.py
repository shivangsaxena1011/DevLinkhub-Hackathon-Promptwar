"""Module 4: What-If Intervention Lab (Flagship Feature).

Allows authorized officers to configure counterfactual intervention scenarios
(infrastructure repair, temporary backup deployment, staffing, schedule rebalancing,
citizen communication, or combined packages), compares them against Baseline (No Action)
with 250-run Monte Carlo uncertainty bands (P10/P50/P90), explicitly documents model
assumptions and risks, saves scenarios, and promotes selected interventions to the
Intervention Impact Ledger (always requiring human approval).
"""

import hashlib
import json
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

import numpy as np

from app.db.database import db_session, log_audit, parse_json_fields
from app.services.forecasting import forecast_complaint_debt

SIMULATION_NOTICE = (
    "HYPOTHETICAL COUNTERFACTUAL SIMULATION: Projected reductions are model-based "
    "scenario estimates conditioned on stated assumptions—NOT proven causal impact."
)

INTERVENTION_CATALOG: Dict[str, Dict[str, Any]] = {
    "pump_repair": {
        "label": "Booster Pump Mechanical Overhaul & Bearing Replacement",
        "base_efficacy_mean": 0.48,
        "base_efficacy_std": 0.08,
        "ramp_up_days": 3,
        "base_cost_inr": 285000.0,
        "resources": "1 PHE mechanical crew, 1 replacement bearing & starter relay kit, 18h maintenance window",
        "assumptions": [
            "Pump PMP-KLR-04 mechanical failure accounts for ~50-60% of supply pressure loss.",
            "33kV feeder voltage sags remain partially unresolved unless paired with power stabilization.",
            "Spare parts are available at Bhopal PHE divisional store within 24 hours.",
        ],
        "risks": [
            "18-hour planned shutdown during repair may cause a temporary 1-day complaint spike if unannounced.",
            "Persistent 33kV voltage sags could re-trip the repaired motor without a voltage stabilizer/DG backup.",
        ],
    },
    "backup_deployment": {
        "label": "Temporary Backup Deployment (Water Tankers + Mobile DG Set)",
        "base_efficacy_mean": 0.34,
        "base_efficacy_std": 0.07,
        "ramp_up_days": 1,
        "base_cost_inr": 195000.0,
        "resources": "6 municipal water tankers (2 trips/day), 1 mobile 125 kVA DG generator for feeder outages",
        "assumptions": [
            "Rapid deployment within 24 hours cushions immediate household distress during peak mornings.",
            "Does not fix underlying pump mechanical wear; effect decays if temporary deployment ends early.",
        ],
        "risks": [
            "Recurring daily diesel and tanker hire costs escalate if root infrastructure is not repaired.",
            "Uneven tanker street access in narrow lanes may leave tail-end households underserved.",
        ],
    },
    "combined_intervention": {
        "label": "Combined Package: Pump Overhaul + Feeder Voltage Stabilizer + 72h Bridge Tankers + SMS Alerts",
        "base_efficacy_mean": 0.76,
        "base_efficacy_std": 0.06,
        "ramp_up_days": 1,
        "base_cost_inr": 540000.0,
        "resources": "PHE mechanical team + MPMKVVCL feeder joint crew + 4 bridge tankers (3 days) + ward SMS advisory",
        "assumptions": [
            "Joint PHE-DISCOM coordination resolves both bearing thermal trips and 33kV voltage sags.",
            "72-hour bridge tankers and proactive Hindi/English SMS alerts prevent repair-window complaint spikes.",
            "OHT-KLR-02 fill pressure stabilizes above 75% by Day 4.",
        ],
        "risks": [
            "Requires cross-department sign-off between PHE and MPMKVVCL within 24 hours.",
            "Higher upfront capital outlay compared to single-measure options.",
        ],
    },
    "temporary_staff": {
        "label": "Deploy Temporary Field Technicians & Valve Operators",
        "base_efficacy_mean": 0.18,
        "base_efficacy_std": 0.06,
        "ramp_up_days": 2,
        "base_cost_inr": 95000.0,
        "resources": "4 contract field technicians + 2 rotational valve operators for 14 days",
        "assumptions": [
            "Improves valve timing consistency and faster manual resets after trips.",
            "Cannot overcome physical pump breakdown or upstream 33kV feeder voltage drops.",
        ],
        "risks": [
            "Low impact if root cause is mechanical/electrical rather than staffing.",
        ],
    },
    "schedule_communication": {
        "label": "Supply Schedule Rebalancing & Proactive Citizen SMS/WhatsApp Advisory",
        "base_efficacy_mean": 0.22,
        "base_efficacy_std": 0.05,
        "ramp_up_days": 1,
        "base_cost_inr": 45000.0,
        "resources": "Ward-level staggered pressure schedule + bilingual Hindi/English SMS advisory",
        "assumptions": [
            "Reduces repeat panic complaints by setting predictable supply timings.",
            "Does not increase total water volume delivered.",
        ],
        "risks": [
            "Citizen trust erodes if announced schedules are missed due to unaddressed pump trips.",
        ],
    },
}


def run_what_if_simulation(
    district_code: str,
    block_code: str,
    department_code: str,
    intervention_type: str,
    horizon_days: int = 14,
    intensity_multiplier: float = 1.0,
    custom_name: Optional[str] = None,
    hypothesis_id: Optional[str] = None,
    save_scenario: bool = False,
    actor_username: str = "demo_viewer",
    actor_role: str = "analyst",
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    if intervention_type not in INTERVENTION_CATALOG:
        raise ValueError(f"Unknown intervention_type '{intervention_type}'. Supported: {list(INTERVENTION_CATALOG.keys())}")

    intensity = max(0.5, min(1.5, float(intensity_multiplier)))
    spec = INTERVENTION_CATALOG[intervention_type]

    # Ground baseline directly in the time-validated Complaint Debt Predictor
    baseline_fc = forecast_complaint_debt(
        district_code=district_code,
        block_code=block_code,
        department_code=department_code,
        horizon_days=horizon_days,
        db_path=db_path,
    )
    baseline_series = baseline_fc["forecast"]
    baseline_vals = np.array([p["predicted_grievances"] for p in baseline_series], dtype=float)
    baseline_total = float(np.sum(baseline_vals))

    # 250-run Monte Carlo counterfactual simulation over efficacy & ramp uncertainty
    seed_bytes = hashlib.sha256(f"{block_code}:{intervention_type}:{horizon_days}:{intensity}".encode("utf-8")).digest()
    rng = np.random.default_rng(int.from_bytes(seed_bytes[:4], "big"))
    n_runs = 250
    eff_samples = np.clip(
        rng.normal(spec["base_efficacy_mean"] * min(1.2, 0.7 + 0.3 * intensity), spec["base_efficacy_std"], size=n_runs),
        0.05,
        0.92,
    )

    ramp_days = spec["ramp_up_days"]
    daily_draws = np.zeros((n_runs, len(baseline_vals)), dtype=float)
    for d_idx, base_v in enumerate(baseline_vals):
        # Smooth ramp-up factor
        ramp_factor = min(1.0, (d_idx + 1) / max(1, ramp_days))
        # Repair-window temporary bump on day 1 for pump_repair alone
        repair_bump = 1.12 if (intervention_type == "pump_repair" and d_idx == 0) else 1.0
        noise = rng.normal(1.0, 0.05, size=n_runs)
        daily_draws[:, d_idx] = np.maximum(0.2, base_v * repair_bump * (1.0 - eff_samples * ramp_factor) * noise)

    totals = np.sum(daily_draws, axis=1)
    p10_total, p50_total, p90_total = np.percentile(totals, [10, 50, 90])

    prevented_p50 = max(0.0, baseline_total - p50_total)
    prevented_p10 = max(0.0, baseline_total - p90_total)  # conservative reduction
    prevented_p90 = max(0.0, baseline_total - p10_total)  # optimistic reduction

    est_cost = round(spec["base_cost_inr"] * intensity, 2)
    cost_per_prevented = round(est_cost / max(1.0, prevented_p50), 2)

    daily_comparison = []
    for i, pt in enumerate(baseline_series):
        p10_d, p50_d, p90_d = np.percentile(daily_draws[:, i], [10, 50, 90])
        daily_comparison.append(
            {
                "date": pt["date"],
                "baseline_grievances": round(float(pt["predicted_grievances"]), 2),
                "scenario_p50": round(float(p50_d), 2),
                "scenario_p10": round(float(p10_d), 2),
                "scenario_p90": round(float(p90_d), 2),
            }
        )

    scenario_id = f"SCN-{uuid.uuid4().hex[:8].upper()}"
    name = custom_name or spec["label"]
    result = {
        "id": scenario_id,
        "name": name,
        "district_code": district_code,
        "block_code": block_code,
        "department_code": department_code,
        "hypothesis_id": hypothesis_id,
        "intervention_type": intervention_type,
        "simulation_notice": SIMULATION_NOTICE,
        "is_hypothetical_simulation": True,
        "horizon_days": horizon_days,
        "intensity_multiplier": intensity,
        "estimated_cost_inr": est_cost,
        "resources_required": spec["resources"],
        "summary_metrics": {
            "baseline_total_grievances": round(baseline_total, 1),
            "scenario_p50_total_grievances": round(float(p50_total), 1),
            "estimated_prevented_grievances_p50": round(float(prevented_p50), 1),
            "estimated_reduction_pct_p50": round(float(prevented_p50 / max(1.0, baseline_total) * 100.0), 1),
            "uncertainty_prevented_p10_to_p90": [round(float(prevented_p10), 1), round(float(prevented_p90), 1)],
            "estimated_cost_per_prevented_grievance_inr": cost_per_prevented,
        },
        "daily_comparison": daily_comparison,
        "assumptions": spec["assumptions"],
        "risks": spec["risks"],
        "positive_consequences": [
            f"Projected {round(float(prevented_p50 / max(1.0, baseline_total) * 100.0), 1)}% median reduction in repeat grievances over {horizon_days} days.",
            "Reduces downstream operational stress on dependent blocks/facilities.",
        ],
        "negative_consequences": spec["risks"] + [
            f"Requires upfront budget allocation of INR {est_cost:,.0f} and field crew reallocation."
        ],
        "citizen_sms_preview": {
            "hi": f"[MP जन-सूचना] {block_code} क्षेत्र में {department_code} सेवा सुधार कार्य ({name}) प्रारंभ किया जा रहा है। वैकल्पिक व्यवस्था सक्रिय है।",
            "en": f"[MP Civic Advisory] Preventive maintenance ({name}) is scheduled in {block_code} ({department_code}). Backup service arrangements are active.",
        },
        "saved": False,
    }

    if save_scenario:
        now_iso = datetime.now(timezone.utc).isoformat()
        with db_session(db_path) as conn:
            conn.execute(
                """
                INSERT INTO intervention_scenarios VALUES
                (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    scenario_id,
                    name,
                    district_code,
                    block_code,
                    department_code,
                    hypothesis_id,
                    intervention_type,
                    json.dumps({"horizon_days": horizon_days, "intensity_multiplier": intensity, "resources": spec["resources"]}),
                    json.dumps({"total": round(baseline_total, 1)}),
                    json.dumps(result["summary_metrics"]),
                    est_cost,
                    json.dumps({"p10_total": round(float(p10_total), 1), "p50_total": round(float(p50_total), 1), "p90_total": round(float(p90_total), 1)}),
                    json.dumps(spec["assumptions"]),
                    json.dumps(spec["risks"]),
                    actor_username,
                    now_iso,
                ),
            )
            log_audit(
                conn,
                actor_username=actor_username,
                actor_role=actor_role,
                action="SAVE_WHAT_IF_SCENARIO",
                resource_type="intervention_scenario",
                resource_id=scenario_id,
                details={"intervention_type": intervention_type, "block_code": block_code, "estimated_cost_inr": est_cost},
                ip_address=ip_address,
            )
        result["saved"] = True

    return result


def compare_preset_scenarios(
    district_code: str = "BPL",
    block_code: str = "BPL-KLR",
    department_code: str = "PHE",
    horizon_days: int = 14,
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    """Compare flagship presets side-by-side: Pump Repair vs. Backup Deployment vs. Combined Package."""
    presets = ["pump_repair", "backup_deployment", "combined_intervention"]
    comparisons = [
        run_what_if_simulation(
            district_code=district_code,
            block_code=block_code,
            department_code=department_code,
            intervention_type=p,
            horizon_days=horizon_days,
            save_scenario=False,
            db_path=db_path,
        )
        for p in presets
    ]
    return {
        "district_code": district_code,
        "block_code": block_code,
        "department_code": department_code,
        "horizon_days": horizon_days,
        "simulation_notice": SIMULATION_NOTICE,
        "scenarios": comparisons,
    }


def list_saved_scenarios(district_code: Optional[str] = None, db_path: Optional[str] = None) -> List[Dict[str, Any]]:
    with db_session(db_path) as conn:
        if district_code and district_code != "ALL":
            rows = conn.execute(
                "SELECT * FROM intervention_scenarios WHERE district_code = ? ORDER BY created_at DESC",
                (district_code,),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM intervention_scenarios ORDER BY created_at DESC").fetchall()

    return [
        parse_json_fields(
            r, ["parameters", "baseline_projection", "scenario_projection", "uncertainty_bounds", "assumptions", "risks"]
        )
        for r in rows
    ]


def promote_scenario_to_ledger(
    scenario_id: str,
    responsible_role: str,
    actor_username: str,
    actor_role: str,
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    """Promote a saved What-If scenario into the Intervention Impact Ledger as 'proposed' (requires human approval)."""
    now_dt = datetime.now(timezone.utc)
    with db_session(db_path) as conn:
        scn = conn.execute("SELECT * FROM intervention_scenarios WHERE id = ?", (scenario_id,)).fetchone()
        if not scn:
            raise KeyError(f"Scenario '{scenario_id}' not found")
        scn = parse_json_fields(scn, ["parameters", "scenario_projection"])

        # Identify matched control block in the same district
        ctrl = conn.execute(
            "SELECT block_code FROM locations WHERE district_code = ? AND is_control_area = 1 LIMIT 1",
            (scn["district_code"],),
        ).fetchone()
        control_block = ctrl["block_code"] if ctrl else None

        # Compute pre-intervention metrics directly from observed DB records
        pre_g = conn.execute(
            """
            SELECT COUNT(*) AS cnt, SUM(is_repeat) AS rep, SUM(sla_violated) AS sla
            FROM grievances
            WHERE block_code = ? AND department_code = ?
            """,
            (scn["block_code"], scn["department_code"]),
        ).fetchone()
        pre_s = conn.execute(
            "SELECT AVG(duration_hours) AS avg_hrs FROM operational_signals WHERE block_code = ?",
            (scn["block_code"],),
        ).fetchone()

        raw_cnt = int(pre_g["cnt"] or 0)
        cnt = max(1, raw_cnt)
        pre_metrics = {
            "avg_daily_grievances": round(raw_cnt / 45.0, 2),
            "repeat_rate_pct": round(100.0 * (pre_g["rep"] or 0) / cnt, 1),
            "sla_breach_pct": round(100.0 * (pre_g["sla"] or 0) / cnt, 1),
            "avg_outage_hours": round(float(pre_s["avg_hrs"] or 0.0), 2),
        }

        ctrl_pre_metrics = {}
        if control_block:
            cg = conn.execute(
                """
                SELECT COUNT(*) AS cnt, SUM(is_repeat) AS rep, SUM(sla_violated) AS sla
                FROM grievances
                WHERE block_code = ? AND department_code = ?
                """,
                (control_block, scn["department_code"]),
            ).fetchone()
            cs = conn.execute(
                "SELECT AVG(duration_hours) AS avg_hrs FROM operational_signals WHERE block_code = ?",
                (control_block,),
            ).fetchone()
            raw_ccnt = int(cg["cnt"] or 0)
            ccnt = max(1, raw_ccnt)
            ctrl_pre_metrics = {
                "avg_daily_grievances": round(raw_ccnt / 45.0, 2),
                "repeat_rate_pct": round(100.0 * (cg["rep"] or 0) / ccnt, 1),
                "sla_breach_pct": round(100.0 * (cg["sla"] or 0) / ccnt, 1),
                "avg_outage_hours": round(float(cs["avg_hrs"] or 0.0), 2),
            }

        int_id = f"INT-{scn['district_code']}-{uuid.uuid4().hex[:5].upper()}"
        planned_start = now_dt.strftime("%Y-%m-%d")
        planned_end = (now_dt + timedelta(days=int(scn["parameters"].get("horizon_days", 14)))).strftime("%Y-%m-%d")

        conn.execute(
            """
            INSERT INTO intervention_ledger VALUES
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'proposed', NULL, NULL, ?, '{}', ?, '{}', 'PENDING_APPROVAL', NULL, ?)
            """,
            (
                int_id,
                scenario_id,
                scn["name"],
                scn["department_code"],
                scn["district_code"],
                scn["block_code"],
                control_block,
                "irregular_water_supply" if scn["department_code"] == "PHE" else "public_service_failure",
                responsible_role,
                scn["parameters"].get("resources", "Departmental engineering crew"),
                scn["estimated_cost_inr"],
                planned_start,
                planned_end,
                json.dumps(pre_metrics),
                json.dumps(ctrl_pre_metrics),
                now_dt.isoformat(),
            ),
        )
        log_audit(
            conn,
            actor_username=actor_username,
            actor_role=actor_role,
            action="PROMOTE_SCENARIO_TO_LEDGER",
            resource_type="intervention_ledger",
            resource_id=int_id,
            details={"scenario_id": scenario_id, "status": "proposed", "human_approval_required": True},
            ip_address=ip_address,
        )
        created = conn.execute("SELECT * FROM intervention_ledger WHERE id = ?", (int_id,)).fetchone()

    return parse_json_fields(
        created, ["pre_metrics", "post_metrics", "control_pre_metrics", "control_post_metrics"]
    )
