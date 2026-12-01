"""Recurring grievance clustering and near-duplicate detection across Hindi & English text."""

from collections import defaultdict
from datetime import datetime
from typing import Any, Dict, List, Optional

import numpy as np

from app.db.database import db_session
from app.ml.embeddings import embedder


def _cosine_similarity_matrix(vecs: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(vecs, axis=1, keepdims=True)
    norms = np.where(norms == 0.0, 1.0, norms)
    normed = vecs / norms
    return np.clip(normed @ normed.T, -1.0, 1.0)


def analyze_grievance_clusters(
    district_code: Optional[str] = None,
    department_code: Optional[str] = None,
    days: int = 30,
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    with db_session(db_path) as conn:
        clauses = ["1=1"]
        params: List[Any] = []
        if district_code and district_code != "ALL":
            clauses.append("g.district_code = ?")
            params.append(district_code)
        if department_code and department_code != "ALL":
            clauses.append("g.department_code = ?")
            params.append(department_code)

        rows = conn.execute(
            f"""
            SELECT g.*, l.block_name, l.district_name, d.name AS department_name
            FROM grievances g
            JOIN locations l ON g.block_code = l.block_code
            JOIN departments d ON g.department_code = d.code
            WHERE {' AND '.join(clauses)}
            ORDER BY g.submitted_at DESC
            LIMIT 400
            """,
            params,
        ).fetchall()

    if not rows:
        return {
            "embedding_backend": embedder.backend_name,
            "total_analyzed": 0,
            "near_duplicate_pairs": 0,
            "clusters": [],
        }

    texts = [r["raw_text_redacted"] for r in rows]
    vecs, backend_name = embedder.encode(texts)
    sim_matrix = _cosine_similarity_matrix(vecs) if len(rows) > 1 else np.ones((1, 1))

    # Detect near-duplicates (same block, cosine >= 0.82, within 7 days)
    duplicate_links: Dict[str, str] = {}
    for i in range(len(rows)):
        for j in range(i + 1, len(rows)):
            if rows[i]["block_code"] != rows[j]["block_code"]:
                continue
            if sim_matrix[i, j] >= 0.82:
                try:
                    dt_i = datetime.fromisoformat(rows[i]["submitted_at"].replace("Z", "+00:00"))
                    dt_j = datetime.fromisoformat(rows[j]["submitted_at"].replace("Z", "+00:00"))
                    if dt_i.tzinfo is None:
                        dt_i = dt_i.replace(tzinfo=dt_j.tzinfo)
                    elif dt_j.tzinfo is None:
                        dt_j = dt_j.replace(tzinfo=dt_i.tzinfo)
                    if abs((dt_i - dt_j).days) <= 7:
                        duplicate_links[rows[j]["id"]] = rows[i]["id"]
                except Exception:
                    continue

    grouped: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for idx, r in enumerate(rows):
        key = f"{r['block_code']}:{r['department_code']}:{r['service_type']}"
        r_copy = dict(r)
        r_copy["_vec_idx"] = idx
        r_copy["near_duplicate_of"] = duplicate_links.get(r["id"])
        grouped[key].append(r_copy)

    clusters: List[Dict[str, Any]] = []
    for key, items in grouped.items():
        idxs = [it["_vec_idx"] for it in items]
        sub_sim = sim_matrix[np.ix_(idxs, idxs)]
        cohesion = float(np.mean(sub_sim)) if len(idxs) > 1 else 1.0
        langs = sorted({it["language"] for it in items})
        repeat_cnt = sum(1 for it in items if it["is_repeat"])
        reopen_cnt = sum(1 for it in items if it["is_reopened"])
        sla_cnt = sum(1 for it in items if it["sla_violated"])
        dup_cnt = sum(1 for it in items if it["near_duplicate_of"])

        clusters.append(
            {
                "cluster_key": key,
                "district_code": items[0]["district_code"],
                "district_name": items[0]["district_name"],
                "block_code": items[0]["block_code"],
                "block_name": items[0]["block_name"],
                "department_code": items[0]["department_code"],
                "department_name": items[0]["department_name"],
                "service_type": items[0]["service_type"],
                "grievance_count": len(items),
                "near_duplicate_count": dup_cnt,
                "repeat_rate_pct": round(100.0 * repeat_cnt / len(items), 1),
                "reopen_rate_pct": round(100.0 * reopen_cnt / len(items), 1),
                "sla_violation_rate_pct": round(100.0 * sla_cnt / len(items), 1),
                "semantic_cohesion": round(cohesion, 3),
                "languages": langs,
                "sample_grievances": [
                    {
                        "id": it["id"],
                        "submitted_at": it["submitted_at"],
                        "language": it["language"],
                        "text": it["raw_text_redacted"],
                        "pii_redacted_count": it["pii_redacted_count"],
                        "near_duplicate_of": it["near_duplicate_of"],
                    }
                    for it in items[:5]
                ],
                "data_provenance": "SYNTHETIC_DEMO",
            }
        )

    clusters.sort(key=lambda c: c["grievance_count"], reverse=True)
    return {
        "embedding_backend": backend_name,
        "total_analyzed": len(rows),
        "near_duplicate_pairs": len(duplicate_links),
        "clusters": clusters,
    }
