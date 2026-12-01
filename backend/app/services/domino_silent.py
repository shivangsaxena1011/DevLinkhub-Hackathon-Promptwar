"""Features 1 & 2: Cross-Department Domino Effect Detector & Silent Failure Detector."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.db.database import db_session, log_audit, parse_json_fields


def get_domino_dependencies(
    district_code: str = "BPL", db_path: Optional[str] = None
) -> Dict[str, Any]:
    """Return cross-department dependency chains and cascading impact graph."""
    with db_session(db_path) as conn:
        rows = conn.execute(
            """
            SELECT * FROM cross_dept_dependencies
            WHERE (? = 'ALL' OR district_code = ?)
            ORDER BY confidence DESC
            """,
            (district_code, district_code),
        ).fetchall()
        deps = [parse_json_fields(r, ["evidence_refs"]) for r in rows]

        # Build department-level domino paths (e.g. ENERGY -> PHE -> HEALTH)
        nodes = sorted({d["source_dept"] for d in deps} | {d["target_dept"] for d in deps})
        edges = [
            {
                "id": d["id"],
                "source": d["source_dept"],
                "target": d["target_dept"],
                "label": f"{d['source_service']} → {d['target_service']} ({int(d['confidence']*100)}%)",
                "confidence": d["confidence"],
                "status": d["validation_status"],
            }
            for d in deps
        ]

        return {
            "district_code": district_code,
            "epistemic_notice": "HYPOTHESIS & DEPENDENCY GRAPH: Relationships require officer validation before operational action.",
            "department_nodes": nodes,
            "dependency_edges": edges,
            "dependencies": deps,
        }


def validate_domino_dependency(
    dep_id: str,
    decision: str,
    officer_notes: str,
    actor_username: str,
    actor_role: str,
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    with db_session(db_path) as conn:
        row = conn.execute("SELECT * FROM cross_dept_dependencies WHERE id = ?", (dep_id,)).fetchone()
        if not row:
            raise ValueError(f"Dependency {dep_id} not found")
        now_iso = datetime.now(timezone.utc).isoformat()
        conn.execute(
            """
            UPDATE cross_dept_dependencies
            SET validation_status = ?, officer_notes = ?, updated_at = ?
            WHERE id = ?
            """,
            (decision, officer_notes, now_iso, dep_id),
        )
        log_audit(
            conn, actor_username, actor_role, f"DOMINO_{decision.upper()}",
            "cross_dept_dependency", dep_id, {"notes": officer_notes}, ip_address,
        )
        updated = conn.execute("SELECT * FROM cross_dept_dependencies WHERE id = ?", (dep_id,)).fetchone()
        return parse_json_fields(updated, ["evidence_refs"])


def detect_silent_failures(
    district_code: str = "ALL", db_path: Optional[str] = None
) -> Dict[str, Any]:
    """Feature 2: Detect deteriorating operational indicators with unusually low complaint volumes.

    Guardrail: Never interprets low complaint volume alone as poor access; requires >= 2
    corroborating operational/asset degradation indicators.
    """
    with db_session(db_path) as conn:
        locs = conn.execute(
            "SELECT * FROM locations WHERE (? = 'ALL' OR district_code = ?)",
            (district_code, district_code),
        ).fetchall()
        g_counts = {
            r["block_code"]: r["c"]
            for r in conn.execute("SELECT block_code, COUNT(*) AS c FROM grievances GROUP BY block_code").fetchall()
        }
        all_sigs = conn.execute("SELECT id, block_code, signal_type, severity, duration_hours FROM operational_signals").fetchall()
        all_assets = conn.execute("SELECT id, block_code, name, status, health_score, capacity_utilization FROM infrastructure_assets").fetchall()

        sigs_by_block: Dict[str, List[Dict[str, Any]]] = {}
        for s in all_sigs:
            sigs_by_block.setdefault(s["block_code"], []).append(s)
        assets_by_block: Dict[str, List[Dict[str, Any]]] = {}
        for a in all_assets:
            assets_by_block.setdefault(a["block_code"], []).append(a)

        findings: List[Dict[str, Any]] = []
        for loc in locs:
            b_code = loc["block_code"]
            g_count = g_counts.get(b_code, 0)
            sigs = sigs_by_block.get(b_code, [])
            assets = assets_by_block.get(b_code, [])

            degraded_assets = [a for a in assets if a["health_score"] < 70 or a["status"] != "operational"]
            high_sev_sigs = [s for s in sigs if s["severity"] >= 0.5]
            g_per_10k = round((g_count / max(loc["population_est"], 1)) * 10000, 2)

            # Silent failure criteria: operational stress (>=1 degraded asset OR >=2 signals) + relatively low grievance rate
            corroborating_indicators = len(degraded_assets) + (1 if len(high_sev_sigs) >= 2 else 0)
            if corroborating_indicators >= 2 and g_per_10k < 12.0:
                severity_score = round(min(0.95, 0.45 + 0.15 * len(degraded_assets) + 0.05 * len(high_sev_sigs)), 2)
                findings.append(
                    {
                        "block_code": b_code,
                        "block_name": loc["block_name"],
                        "district_code": loc["district_code"],
                        "grievances_per_10k": g_per_10k,
                        "total_grievances": g_count,
                        "degraded_assets_count": len(degraded_assets),
                        "operational_signals_count": len(sigs),
                        "severity_score": severity_score,
                        "uncertainty_note": "Low complaint volume may reflect either genuine resilience or reporting/access barriers; field verification required.",
                        "supporting_evidence": [a["id"] for a in degraded_assets] + [s["id"] for s in high_sev_sigs[:3]],
                        "recommended_steps": [
                            f"Verify physical service quality in {loc['block_name']} ({loc['ward_cluster']})",
                            "Check CM Helpline 181 outreach / reporting accessibility in low-volume wards",
                        ],
                    }
                )

        return {
            "district_code": district_code,
            "guardrail": "SILENT FAILURE GUARDRAIL: Low complaint volume is NEVER flagged on its own; >=2 operational degradation signals are required.",
            "silent_failure_candidates": sorted(findings, key=lambda x: x["severity_score"], reverse=True),
        }
