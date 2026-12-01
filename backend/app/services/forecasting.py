"""Module 3: Complaint Debt Predictor.

Forecasts future grievance risk at aggregated (district, block, department, day) levels
using strictly time-based expanding-window validation (zero data leakage), explainable
regularized Ridge regression (closed-form NumPy solver), 80%/95% prediction intervals,
early-warning triggers, and data-quality indicators.
"""

from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from app.db.database import db_session

FORECAST_DISCLAIMER = (
    "MODEL RISK ESTIMATE: Predicted complaint-debt figures represent statistical risk "
    "estimates derived from historical synthetic patterns and operational signals—NOT "
    "guaranteed future citizen complaints."
)


def _fit_ridge(X: np.ndarray, y: np.ndarray, alpha: float = 3.0) -> Tuple[np.ndarray, float]:
    """Closed-form L2-regularized Ridge regression with unpenalized intercept."""
    x_mean = np.mean(X, axis=0)
    y_mean = float(np.mean(y))
    Xc = X - x_mean
    yc = y - y_mean
    n_feat = X.shape[1]
    coef = np.linalg.solve(Xc.T @ Xc + alpha * np.eye(n_feat), Xc.T @ yc)
    intercept = y_mean - float(x_mean @ coef)
    return coef, intercept


def forecast_complaint_debt(
    district_code: str = "BPL",
    block_code: str = "BPL-KLR",
    department_code: str = "PHE",
    horizon_days: int = 14,
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    horizon_days = max(3, min(30, int(horizon_days)))

    with db_session(db_path) as conn:
        loc = conn.execute("SELECT * FROM locations WHERE block_code = ?", (block_code,)).fetchone()
        g_rows = conn.execute(
            """
            SELECT substr(submitted_at, 1, 10) AS day, COUNT(*) AS cnt,
                   SUM(is_repeat) AS repeats, SUM(sla_violated) AS sla_breaches
            FROM grievances
            WHERE block_code = ? AND department_code = ?
            GROUP BY substr(submitted_at, 1, 10)
            ORDER BY day ASC
            """,
            (block_code, department_code),
        ).fetchall()
        s_rows = conn.execute(
            """
            SELECT substr(recorded_at, 1, 10) AS day,
                   SUM(duration_hours) AS outage_hours,
                   AVG(severity) AS avg_severity,
                   COUNT(*) AS signal_events
            FROM operational_signals
            WHERE block_code = ?
            GROUP BY substr(recorded_at, 1, 10)
            ORDER BY day ASC
            """,
            (block_code,),
        ).fetchall()

    if len(g_rows) < 12:
        return {
            "district_code": district_code,
            "block_code": block_code,
            "location_label": f"{loc['block_name']}, {loc['district_name']}" if loc else block_code,
            "department_code": department_code,
            "horizon_days": horizon_days,
            "disclaimer": FORECAST_DISCLAIMER,
            "projected_complaint_debt_total": 0.0,
            "risk_tier": "STABLE",
            "model_comparison": {},
            "data_quality": {
                "score": 0.2,
                "status": "INSUFFICIENT_HISTORY",
                "observed_days": len(g_rows),
                "observed_grievance_days": len(g_rows),
                "observed_signal_days": len(s_rows),
                "total_window_days": len(g_rows),
            },
            "history": [],
            "forecast": [],
            "validation": {},
            "feature_explanations": [],
            "early_warning_signals": [],
            "data_provenance": "SYNTHETIC_DEMO",
        }

    start_dt = datetime.strptime(g_rows[0]["day"], "%Y-%m-%d")
    end_dt = datetime.strptime(g_rows[-1]["day"], "%Y-%m-%d")
    total_days = (end_dt - start_dt).days + 1
    days = [(start_dt + timedelta(days=i)).strftime("%Y-%m-%d") for i in range(total_days)]

    g_map = {r["day"]: r for r in g_rows}
    s_map = {r["day"]: r for r in s_rows}

    y_counts = np.array([float(g_map.get(d, {}).get("cnt", 0)) for d in days], dtype=float)
    outage_hrs = np.array([float(s_map.get(d, {}).get("outage_hours", 0.0)) for d in days], dtype=float)
    sig_sev = np.array([float(s_map.get(d, {}).get("avg_severity", 0.0)) for d in days], dtype=float)
    sig_cnt = np.array([float(s_map.get(d, {}).get("signal_events", 0.0)) for d in days], dtype=float)

    feature_names = [
        "Grievance Lag-1 (Yesterday)",
        "7-Day Rolling Complaint Momentum",
        "Operational Outage Hours (Lag-1)",
        "3-Day Mean Signal Severity",
        "Signal Event Frequency (3-Day)",
        "Trend Index (Escalation Drift)",
    ]

    def _build_features(t: int, y_arr: np.ndarray, oh_arr: np.ndarray, sv_arr: np.ndarray, sc_arr: np.ndarray) -> np.ndarray:
        lag1 = y_arr[t - 1]
        roll7 = float(np.mean(y_arr[max(0, t - 7) : t]))
        oh_lag1 = oh_arr[t - 1]
        sv_roll3 = float(np.mean(sv_arr[max(0, t - 3) : t]))
        sc_roll3 = float(np.mean(sc_arr[max(0, t - 3) : t]))
        trend = float(t) / max(1.0, float(len(days)))
        return np.array([lag1, roll7, oh_lag1, sv_roll3, sc_roll3, trend], dtype=float)

    X_list, y_list = [], []
    for t in range(7, len(days)):
        X_list.append(_build_features(t, y_counts, outage_hrs, sig_sev, sig_cnt))
        y_list.append(y_counts[t])

    X = np.vstack(X_list)
    y = np.array(y_list, dtype=float)

    # Strict chronological holdout (zero future leakage)
    split_idx = min(len(X) - 2, max(4, int(len(X) * 0.75))) if len(X) >= 6 else max(1, int(len(X) * 0.75))
    X_train, y_train = X[:split_idx], y[:split_idx]
    X_val, y_val = X[split_idx:], y[split_idx:]

    val_coef, val_int = _fit_ridge(X_train, y_train, alpha=3.0)
    val_preds = np.maximum(0.0, X_val @ val_coef + val_int)
    residuals = y_val - val_preds

    mae = float(np.mean(np.abs(residuals))) if len(residuals) else 0.0
    rmse = float(np.sqrt(np.mean(residuals**2))) if len(residuals) else 0.0
    mape = float(np.mean(np.abs(residuals) / np.maximum(1.0, y_val)) * 100.0) if len(residuals) else 0.0
    resid_std = max(0.75, float(np.std(residuals)) if len(residuals) > 1 else 1.2)

    final_coef, final_int = _fit_ridge(X, y, alpha=3.0)

    latest_x = X[-1]
    raw_contribs = final_coef * latest_x
    total_abs = float(np.sum(np.abs(raw_contribs))) or 1.0
    feature_explanations = [
        {
            "feature": feature_names[i],
            "coefficient": round(float(final_coef[i]), 3),
            "latest_value": round(float(latest_x[i]), 2),
            "contribution_share_pct": round(float(abs(raw_contribs[i]) / total_abs * 100.0), 1),
            "direction": "increases_risk" if raw_contribs[i] >= 0 else "reduces_risk",
        }
        for i in range(len(feature_names))
    ]
    feature_explanations.sort(key=lambda f: f["contribution_share_pct"], reverse=True)

    y_ext = list(y_counts)
    oh_ext = list(outage_hrs)
    sv_ext = list(sig_sev)
    sc_ext = list(sig_cnt)

    recent_oh = float(np.mean(outage_hrs[-7:]))
    recent_sv = float(np.mean(sig_sev[-7:]))
    recent_sc = float(np.mean(sig_cnt[-7:]))

    forecast_points = []
    cumulative_debt = 0.0
    for step in range(1, horizon_days + 1):
        t = len(y_ext)
        feat = _build_features(t, np.array(y_ext), np.array(oh_ext), np.array(sv_ext), np.array(sc_ext))
        pred = float(np.clip(float(feat @ final_coef + final_int), 0.2, 40.0))
        sigma_h = resid_std * (1.0 + 0.14 * np.sqrt(step))
        lo80, hi80 = max(0.0, pred - 1.28 * sigma_h), pred + 1.28 * sigma_h
        lo95, hi95 = max(0.0, pred - 1.96 * sigma_h), pred + 1.96 * sigma_h
        f_date = (end_dt + timedelta(days=step)).strftime("%Y-%m-%d")

        forecast_points.append(
            {
                "date": f_date,
                "predicted_grievances": round(pred, 2),
                "lower_80": round(lo80, 2),
                "upper_80": round(hi80, 2),
                "lower_95": round(lo95, 2),
                "upper_95": round(hi95, 2),
                "is_prediction": True,
            }
        )
        cumulative_debt += pred
        y_ext.append(pred)
        oh_ext.append(recent_oh)
        sv_ext.append(recent_sv)
        sc_ext.append(recent_sc)

    early_warnings = []
    baseline_avg = float(np.mean(y_counts[:14])) if len(y_counts) >= 14 else float(np.mean(y_counts))
    recent_avg = float(np.mean(y_counts[-7:]))
    if recent_avg > baseline_avg * 1.6:
        early_warnings.append(
            {
                "signal": "Grievance Velocity Surge",
                "severity": "HIGH",
                "detail": f"7-day average ({recent_avg:.1f}/day) is {recent_avg / max(0.5, baseline_avg):.1f}x above early baseline ({baseline_avg:.1f}/day).",
            }
        )
    if recent_oh >= 4.0:
        early_warnings.append(
            {
                "signal": "Sustained Operational Downtime",
                "severity": "CRITICAL",
                "detail": f"Mean daily operational outage/downtime reached {recent_oh:.1f} hours over the past 7 days.",
            }
        )
    if recent_sv >= 0.6:
        early_warnings.append(
            {
                "signal": "High-Severity Asset Stress",
                "severity": "HIGH",
                "detail": f"Recent operational signal severity averages {recent_sv:.2f} (threshold 0.60).",
            }
        )

    coverage_ratio = len(g_rows) / max(1, total_days)
    sig_coverage = len(s_rows) / max(1, total_days)
    dq_score = round(min(1.0, 0.55 * coverage_ratio + 0.45 * min(1.0, sig_coverage * 1.5)), 2)

    history = [
        {
            "date": days[i],
            "actual_grievances": int(y_counts[i]),
            "outage_hours": round(float(outage_hrs[i]), 1),
            "signal_severity": round(float(sig_sev[i]), 2),
        }
        for i in range(len(days))
    ]

    ma_baseline_total = round(recent_avg * horizon_days, 1)
    ridge_total = round(cumulative_debt, 1)
    disagreement_pct = round(abs(ridge_total - ma_baseline_total) / max(ma_baseline_total, 1.0) * 100.0, 1)
    shift_detected = recent_avg > baseline_avg * 1.5 or dq_score < 0.6

    return {
        "district_code": district_code,
        "block_code": block_code,
        "location_label": f"{loc['block_name']}, {loc['district_name']}" if loc else block_code,
        "department_code": department_code,
        "horizon_days": horizon_days,
        "disclaimer": FORECAST_DISCLAIMER,
        "projected_complaint_debt_total": ridge_total,
        "risk_tier": "CRITICAL" if recent_avg >= 6.0 else ("ELEVATED" if recent_avg >= 3.0 else "STABLE"),
        "model_comparison": {
            "ridge_signal_aware_total": ridge_total,
            "moving_average_baseline_total": ma_baseline_total,
            "model_disagreement_pct": disagreement_pct,
            "disagreement_status": "HIGH_DISAGREEMENT" if disagreement_pct >= 20.0 else "ALIGNED",
            "distribution_shift_flag": shift_detected,
            "confidence_note": (
                "Distribution shift or sparse history detected; human review required before acting on forecast."
                if shift_detected
                else "Ridge and Moving-Average baselines are within normal agreement bounds."
            ),
        },
        "validation": {
            "method": "Expanding-window chronological holdout (zero future leakage)",
            "train_days": int(len(X_train)),
            "validation_days": int(len(X_val)),
            "mae": round(mae, 2),
            "rmse": round(rmse, 2),
            "mape_pct": round(mape, 1),
        },
        "data_quality": {
            "score": dq_score,
            "status": "GOOD" if dq_score >= 0.75 else ("MODERATE" if dq_score >= 0.5 else "SPARSE"),
            "observed_grievance_days": len(g_rows),
            "observed_signal_days": len(s_rows),
            "total_window_days": total_days,
        },
        "feature_explanations": feature_explanations,
        "early_warning_signals": early_warnings,
        "history": history,
        "forecast": forecast_points,
        "data_provenance": "SYNTHETIC_DEMO",
    }
