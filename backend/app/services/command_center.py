"""Module 7: Command Intelligence Centre.

Aggregates district service risk maps, emerging failure hotspots, departmental
reliability KPIs, historical trends, global search, and notification centre.
"""

from typing import Any, Dict, List, Optional

from app.core.config import PROVENANCE_NOTICE
from app.db.database import db_session


def get_command_overview(
    district_code: str = "ALL",
    department_code: str = "ALL",
    days: int = 30,
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    with db_session(db_path) as conn:
        g_clauses = ["1=1"]
        g_params: List[Any] = []
        if district_code and district_code != "ALL":
            g_clauses.append("g.district_code = ?")
            g_params.append(district_code)
        if department_code and department_code != "ALL":
            g_clauses.append("g.department_code = ?")
            g_params.append(department_code)

        kpis = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total_grievances,
                SUM(is_repeat) AS repeat_grievances,
                SUM(is_reopened) AS reopened_grievances,
                SUM(sla_violated) AS sla_violations,
                SUM(pii_redacted_count) AS pii_redacted_tokens
            FROM grievances g
            WHERE {' AND '.join(g_clauses)}
            """,
            g_params,
        ).fetchone()

        s_clauses = ["1=1"]
        s_params: List[Any] = []
        if district_code and district_code != "ALL":
            s_clauses.append("district_code = ?")
            s_params.append(district_code)
        if department_code and department_code != "ALL":
            s_clauses.append("department_code = ?")
            s_params.append(department_code)

        sig_kpis = conn.execute(
            f"""
            SELECT COUNT(*) AS total_signals,
                   AVG(severity) AS avg_severity,
                   SUM(duration_hours) AS total_outage_hours
            FROM operational_signals
            WHERE {' AND '.join(s_clauses)}
            """,
            s_params,
        ).fetchone()

        # Pre-aggregate operational signals by block (eliminates correlated per-row subqueries)
        sig_by_block_rows = conn.execute(
            """
            SELECT block_code, COUNT(*) AS signal_count, COALESCE(AVG(severity), 0) AS avg_signal_severity
            FROM operational_signals
            GROUP BY block_code
            """
        ).fetchall()
        sig_by_block = {r["block_code"]: r for r in sig_by_block_rows}

        # Block-level risk hotspots (aggregated geography only - privacy preserving)
        hotspots = conn.execute(
            f"""
            SELECT
                l.district_code, l.district_name, l.block_code, l.block_name,
                l.ward_cluster, l.population_est, l.centroid_lat, l.centroid_lon, l.is_control_area,
                COUNT(g.id) AS grievance_count,
                SUM(g.is_repeat) AS repeat_count,
                SUM(g.sla_violated) AS sla_violations
            FROM locations l
            LEFT JOIN grievances g ON g.block_code = l.block_code
                {'AND g.department_code = ?' if (department_code and department_code != 'ALL') else ''}
            WHERE {'l.district_code = ?' if (district_code and district_code != 'ALL') else '1=1'}
            GROUP BY l.block_code
            ORDER BY grievance_count DESC
            """,
            ([department_code] if (department_code and department_code != "ALL") else [])
            + ([district_code] if (district_code and district_code != "ALL") else []),
        ).fetchall()

        enriched_hotspots = []
        for h in hotspots:
            g_cnt = h["grievance_count"] or 0
            sig_info = sig_by_block.get(h["block_code"], {})
            s_cnt = sig_info.get("signal_count", 0) or 0
            s_sev = float(sig_info.get("avg_signal_severity", 0.0) or 0.0)
            risk_score = round(min(100.0, g_cnt * 0.22 + s_cnt * 0.45 + s_sev * 35.0), 1)
            tier = "CRITICAL" if risk_score >= 70 else ("ELEVATED" if risk_score >= 40 else "STABLE")
            enriched_hotspots.append({**h, "signal_count": s_cnt, "avg_signal_severity": s_sev, "risk_score": risk_score, "risk_tier": tier})

        # Departmental reliability scorecard (single GROUP BY signal join)
        sig_by_dept = {
            r["department_code"]: r["cnt"]
            for r in conn.execute("SELECT department_code, COUNT(*) AS cnt FROM operational_signals GROUP BY department_code").fetchall()
        }
        dept_perf = conn.execute(
            """
            SELECT
                d.code, d.name, d.service_domain, d.sla_target_days,
                COUNT(g.id) AS grievances,
                COALESCE(SUM(g.sla_violated), 0) AS sla_violations,
                COALESCE(SUM(g.is_repeat), 0) AS repeats
            FROM departments d
            LEFT JOIN grievances g ON g.department_code = d.code
            GROUP BY d.code
            ORDER BY grievances DESC
            """
        ).fetchall()
        for dp in dept_perf:
            tot = max(1, dp["grievances"])
            dp["operational_alerts"] = sig_by_dept.get(dp["code"], 0)
            dp["reliability_index"] = round(max(10.0, 100.0 - (dp["sla_violations"] / tot * 60.0) - (dp["repeats"] / tot * 30.0)), 1)

        # Daily historical trend (filter signals with same district/department filters!)
        sig_daily_rows = conn.execute(
            f"""
            SELECT substr(recorded_at, 1, 10) AS date, COUNT(*) AS cnt
            FROM operational_signals
            WHERE {' AND '.join(s_clauses)}
            GROUP BY substr(recorded_at, 1, 10)
            """,
            s_params,
        ).fetchall()
        sig_daily_map = {r["date"]: r["cnt"] for r in sig_daily_rows}

        trends_raw = conn.execute(
            f"""
            SELECT substr(g.submitted_at, 1, 10) AS date,
                   COUNT(*) AS grievances,
                   SUM(g.sla_violated) AS sla_violations
            FROM grievances g
            WHERE {' AND '.join(g_clauses)}
            GROUP BY substr(g.submitted_at, 1, 10)
            ORDER BY date ASC
            """,
            g_params,
        ).fetchall()
        trends = [{**t, "signals": sig_daily_map.get(t["date"], 0)} for t in trends_raw]

        # Priority hypotheses & interventions counts
        hyp_cnt = conn.execute("SELECT COUNT(*) AS c FROM root_cause_hypotheses WHERE officer_status = 'pending'").fetchone()["c"]
        int_rows = conn.execute("SELECT status, COUNT(*) AS c FROM intervention_ledger GROUP BY status").fetchall()
        int_summary = {r["status"]: r["c"] for r in int_rows}

        districts = conn.execute("SELECT DISTINCT district_code, district_name FROM locations ORDER BY district_name").fetchall()
        departments = conn.execute("SELECT code, name FROM departments ORDER BY name").fetchall()

    total_g = max(1, kpis["total_grievances"] or 0)
    return {
        "provenance_notice": PROVENANCE_NOTICE,
        "filters": {"district_code": district_code, "department_code": department_code, "days": days},
        "districts": districts,
        "departments": departments,
        "kpis": {
            "total_grievances": kpis["total_grievances"] or 0,
            "repeat_rate_pct": round(100.0 * (kpis["repeat_grievances"] or 0) / total_g, 1),
            "sla_violation_rate_pct": round(100.0 * (kpis["sla_violations"] or 0) / total_g, 1),
            "pii_redacted_tokens": kpis["pii_redacted_tokens"] or 0,
            "operational_signals": sig_kpis["total_signals"] or 0,
            "total_outage_hours": round(float(sig_kpis["total_outage_hours"] or 0.0), 1),
            "pending_hypotheses": hyp_cnt,
            "interventions_by_status": int_summary,
        },
        "hotspots": enriched_hotspots,
        "departmental_reliability": dept_perf,
        "historical_trends": trends[-days:],
        "data_provenance": "SYNTHETIC_DEMO",
    }


def global_search(query: str, db_path: Optional[str] = None) -> Dict[str, Any]:
    cleaned = query.strip()
    if len(cleaned) < 2:
        return {"query": query, "hypotheses": [], "assets": [], "interventions": [], "grievances": []}
    q = f"%{cleaned}%"
    with db_session(db_path) as conn:
        hyps = conn.execute(
            "SELECT id, title, block_code, department_code, confidence_score, officer_status FROM root_cause_hypotheses WHERE title LIKE ? OR description LIKE ? LIMIT 8",
            (q, q),
        ).fetchall()
        assets = conn.execute(
            "SELECT id, asset_code, name, block_code, status, health_score FROM infrastructure_assets WHERE name LIKE ? OR asset_code LIKE ? LIMIT 8",
            (q, q),
        ).fetchall()
        interventions = conn.execute(
            "SELECT id, title, block_code, status, outcome_verdict FROM intervention_ledger WHERE title LIKE ? LIMIT 8",
            (q,),
        ).fetchall()
        grievances = conn.execute(
            "SELECT id, block_code, department_code, language, raw_text_redacted, submitted_at FROM grievances WHERE raw_text_redacted LIKE ? LIMIT 8",
            (q,),
        ).fetchall()
    return {
        "query": query,
        "hypotheses": hyps,
        "assets": assets,
        "interventions": interventions,
        "grievances": grievances,
    }


def get_notifications(db_path: Optional[str] = None) -> List[Dict[str, Any]]:
    with db_session(db_path) as conn:
        failed_assets = conn.execute(
            "SELECT id, name, block_code, health_score FROM infrastructure_assets WHERE status IN ('failed', 'degraded') ORDER BY health_score ASC LIMIT 4"
        ).fetchall()
        pending_hyps = conn.execute(
            "SELECT id, title, block_code, confidence_score FROM root_cause_hypotheses WHERE officer_status = 'pending' ORDER BY confidence_score DESC LIMIT 3"
        ).fetchall()
        proposed_ints = conn.execute(
            "SELECT id, title, block_code FROM intervention_ledger WHERE status = 'proposed' LIMIT 3"
        ).fetchall()

    notes = []
    for a in failed_assets:
        notes.append(
            {
                "id": f"NTF-AST-{a['id']}",
                "severity": "CRITICAL" if a["health_score"] < 40 else "WARNING",
                "category": "DIGITAL_TWIN_ALERT",
                "title": f"Asset Health Degraded: {a['name']}",
                "detail": f"Block {a['block_code']} — simulated health score {a['health_score']}/100.",
            }
        )
    for h in pending_hyps:
        notes.append(
            {
                "id": f"NTF-HYP-{h['id']}",
                "severity": "INFO",
                "category": "HYPOTHESIS_REVIEW",
                "title": f"Root-Cause Review Pending ({int(h['confidence_score']*100)}% conf)",
                "detail": h["title"],
            }
        )
    for i in proposed_ints:
        notes.append(
            {
                "id": f"NTF-INT-{i['id']}",
                "severity": "ACTION_REQUIRED",
                "category": "HUMAN_APPROVAL",
                "title": f"Intervention Awaiting Officer Approval: {i['id']}",
                "detail": i["title"],
            }
        )
    return notes
