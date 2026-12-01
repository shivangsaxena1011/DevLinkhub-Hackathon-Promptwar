"""Module 2: Service Failure Digital Twin.

Virtual operational model of Madhya Pradesh demonstration districts mapping
infrastructure assets, service dependencies, affected locations, and cascading
failure propagation. Explicitly labelled as a simulated model.
"""

from collections import deque
from typing import Any, Dict, List, Optional

from app.db.database import db_session, parse_json_fields

SIMULATION_DISCLAIMER = (
    "SIMULATED DIGITAL TWIN: This virtual district model uses synthetic topology and "
    "demonstration asset states. It is NOT connected to live Madhya Pradesh SCADA, "
    "DISCOM, or PHE telemetry."
)


def get_district_digital_twin(
    district_code: str = "BPL", db_path: Optional[str] = None
) -> Dict[str, Any]:
    with db_session(db_path) as conn:
        locations = conn.execute(
            "SELECT * FROM locations WHERE district_code = ?", (district_code,)
        ).fetchall()
        assets_raw = conn.execute(
            "SELECT * FROM infrastructure_assets WHERE district_code = ?", (district_code,)
        ).fetchall()
        recent_signals = conn.execute(
            """
            SELECT asset_id, COUNT(*) AS signal_count, MAX(severity) AS max_severity
            FROM operational_signals
            WHERE district_code = ? AND asset_id IS NOT NULL
            GROUP BY asset_id
            """,
            (district_code,),
        ).fetchall()

    sig_map = {r["asset_id"]: r for r in recent_signals}
    assets = []
    edges = []

    for idx, a in enumerate(assets_raw):
        parsed = parse_json_fields(a, ["depends_on_asset_ids"])
        sig_info = sig_map.get(parsed["id"], {"signal_count": 0, "max_severity": 0.0})
        parsed["recent_signal_count"] = sig_info["signal_count"]
        parsed["recent_max_severity"] = sig_info["max_severity"]
        assets.append(parsed)

        for dep_id in parsed["depends_on_asset_ids"]:
            edges.append(
                {
                    "id": f"dep_{dep_id}_{parsed['id']}",
                    "source": dep_id,
                    "target": parsed["id"],
                    "dependency_type": "operational_supply_dependency",
                }
            )

    return {
        "district_code": district_code,
        "simulation_disclaimer": SIMULATION_DISCLAIMER,
        "is_live_government_data": False,
        "locations": locations,
        "assets": assets,
        "dependency_edges": edges,
        "data_provenance": "SYNTHETIC_DEMO",
    }


def simulate_failure_cascade(
    district_code: str,
    trigger_asset_id: str,
    severity_drop: float = 0.8,
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    """Propagate a simulated failure downstream through the dependency graph (BFS)."""
    twin = get_district_digital_twin(district_code, db_path=db_path)
    asset_by_id = {a["id"]: a for a in twin["assets"]}
    if trigger_asset_id not in asset_by_id:
        raise KeyError(f"Asset '{trigger_asset_id}' not found in district '{district_code}'")

    children: Dict[str, List[str]] = {a["id"]: [] for a in twin["assets"]}
    for edge in twin["dependency_edges"]:
        if edge["source"] in children:
            children[edge["source"]].append(edge["target"])

    loc_pop = {l["block_code"]: l["population_est"] for l in twin["locations"]}
    affected: List[Dict[str, Any]] = []
    visited = {trigger_asset_id}
    queue = deque([(trigger_asset_id, 0, severity_drop)])

    while queue:
        curr_id, hop, impact = queue.popleft()
        asset = asset_by_id[curr_id]
        affected.append(
            {
                "asset_id": curr_id,
                "asset_code": asset["asset_code"],
                "name": asset["name"],
                "asset_type": asset["asset_type"],
                "department_code": asset["department_code"],
                "block_code": asset["block_code"],
                "cascade_hop": hop,
                "estimated_service_degradation_pct": round(min(100.0, impact * 100.0), 1),
                "projected_health_score": round(max(5.0, asset["health_score"] * (1.0 - impact * 0.65)), 1),
            }
        )
        for nxt in children.get(curr_id, []):
            if nxt not in visited:
                visited.add(nxt)
                # Attenuate slightly at each downstream hop
                queue.append((nxt, hop + 1, round(impact * 0.82, 3)))

    impacted_blocks = sorted({a["block_code"] for a in affected})
    est_pop = sum(loc_pop.get(b, 0) for b in impacted_blocks)
    impacted_depts = sorted({a["department_code"] for a in affected})

    return {
        "district_code": district_code,
        "trigger_asset_id": trigger_asset_id,
        "simulation_disclaimer": SIMULATION_DISCLAIMER,
        "cascade_hops_count": max((a["cascade_hop"] for a in affected), default=0),
        "affected_assets": affected,
        "affected_blocks": impacted_blocks,
        "affected_departments": impacted_depts,
        "estimated_exposed_population": est_pop,
        "is_hypothetical_simulation": True,
    }
