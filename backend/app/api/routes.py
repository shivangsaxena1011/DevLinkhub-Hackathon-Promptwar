"""CIVIC PULSE REST API v1 — All 7 Core Intelligence Modules + Auth, CSV Import, and Audit Log."""

import time
from collections import defaultdict
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field

from app.core.config import APP_NAME, APP_VERSION, DEMO_MODE_ENABLED, GOVERNANCE_POLICIES, IS_SERVERLESS, PROVENANCE_NOTICE
from app.core.security import (
    ROLE_PERMISSIONS,
    create_access_token,
    get_client_ip,
    get_current_user,
    get_optional_user,
    hash_password,
    require_roles,
    verify_password,
)
from app.db.database import db_session, log_audit, parse_json_fields
from app.ml.clustering import analyze_grievance_clusters
from app.services.command_center import get_command_overview, get_notifications, global_search
from app.services.digital_twin import get_district_digital_twin, simulate_failure_cascade
from app.services.forecasting import forecast_complaint_debt
from app.services.ingestion import ingest_csv_data
from app.services.investigator import run_multi_agent_investigation
from app.services.ledger import (
    add_officer_feedback,
    approve_intervention,
    list_interventions,
    record_post_observation,
)
from app.services.root_cause import get_root_cause_graph, review_hypothesis
from app.services.domino_silent import (
    detect_silent_failures,
    get_domino_dependencies,
    validate_domino_dependency,
)
from app.services.governance_signals import (
    get_privacy_guardian_report,
    list_early_warning_alerts,
    list_voice_signals,
    scan_text_for_privacy,
    submit_voice_signal,
    update_alert_status,
    update_voice_transcript,
)
from app.services.planning_policy import (
    approve_resource_allocation,
    check_policy_reality,
    compute_resource_allocation,
    simulate_policy_impact,
)
from app.services.time_dna import (
    get_time_machine_view,
    match_failure_dna,
    query_civic_memory,
    review_failure_dna,
    validate_civic_memory,
)
from app.services.simulator import (
    INTERVENTION_CATALOG,
    compare_preset_scenarios,
    list_saved_scenarios,
    promote_scenario_to_ledger,
    run_what_if_simulation,
)

router = APIRouter(prefix="/api/v1")

# Lightweight sliding-window rate limiter for auth & ingestion endpoints
_RATE_BUCKETS: Dict[str, List[float]] = defaultdict(list)
DEMO_USERNAMES = {"collector_bpl", "phe_officer", "field_eng_klr", "policy_analyst", "gov_auditor"}


def _enforce_rate_limit(request: Request, bucket: str, max_requests: int = 60, window_sec: int = 60) -> None:
    ip = get_client_ip(request)
    if ip == "testclient":
        return
    now = time.time()
    if len(_RATE_BUCKETS) > 1000:
        stale_keys = [k for k, ts in _RATE_BUCKETS.items() if not ts or (now - ts[-1]) >= window_sec]
        for k in stale_keys:
            _RATE_BUCKETS.pop(k, None)
    key = f"{bucket}:{ip}"
    recent = [t for t in _RATE_BUCKETS[key] if now - t < window_sec]
    if len(recent) >= max_requests:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Too many requests; please retry shortly.")
    recent.append(now)
    _RATE_BUCKETS[key] = recent


# ---------- Pydantic Request Models ----------

class LoginRequest(BaseModel):
    username: str
    password: str


class HypothesisReviewRequest(BaseModel):
    decision: str = Field(..., pattern="^(accepted|rejected|amended)$")
    officer_notes: str = Field(..., min_length=3, max_length=1000)
    amended_title: Optional[str] = Field(None, max_length=256)


class CascadeRequest(BaseModel):
    district_code: str = "BPL"
    trigger_asset_id: str = "AST-FDR-BPL-07"
    severity_drop: float = Field(0.8, ge=0.1, le=1.0)


class WhatIfRequest(BaseModel):
    district_code: str = "BPL"
    block_code: str = "BPL-KLR"
    department_code: str = "PHE"
    intervention_type: str = "combined_intervention"
    horizon_days: int = Field(14, ge=3, le=30)
    intensity_multiplier: float = Field(1.0, ge=0.5, le=1.5)
    custom_name: Optional[str] = None
    hypothesis_id: Optional[str] = "HYP-BPL-KLR-01"
    save_scenario: bool = False


class PromoteScenarioRequest(BaseModel):
    responsible_role: str = Field("Executive Engineer (PHE Bhopal)", min_length=3)


class ApproveInterventionRequest(BaseModel):
    approve: bool = True
    notes: str = Field(..., min_length=3, max_length=1000)


class ObservationRequest(BaseModel):
    observation_mode: str = Field("simulated_success", pattern="^(simulated_success|simulated_no_impact|simulated_partial|custom)$")
    custom_post_metrics: Optional[Dict[str, float]] = None


class FeedbackRequest(BaseModel):
    feedback: str = Field(..., min_length=3, max_length=1000)


class InvestigatorRequest(BaseModel):
    district_code: str = "BPL"
    block_code: str = "BPL-KLR"
    department_code: str = "PHE"


class CsvImportRequest(BaseModel):
    dataset_type: str = Field(..., pattern="^(grievances|operational_signals)$")
    csv_content: str = Field(..., min_length=10)
    provenance_label: str = Field("UPLOADED_CSV", max_length=64)


# ---------- Auth & System Provenance ----------

@router.post("/auth/login", tags=["Auth"])
def login(body: LoginRequest, request: Request) -> Dict[str, Any]:
    _enforce_rate_limit(request, "auth_login", max_requests=30, window_sec=60)
    with db_session() as conn:
        user = conn.execute("SELECT * FROM users WHERE username = ? AND is_active = 1", (body.username,)).fetchone()
        if not user or not verify_password(body.password, user["password_hash"]):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")

        token = create_access_token(
            {
                "sub": user["username"],
                "full_name": user["full_name"],
                "role": user["role"],
                "department_code": user["department_code"],
                "district_code": user["district_code"],
            }
        )
        log_audit(
            conn,
            actor_username=user["username"],
            actor_role=user["role"],
            action="USER_LOGIN",
            resource_type="auth",
            resource_id=user["username"],
            details={"district_code": user["district_code"]},
            ip_address=get_client_ip(request),
        )
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "username": user["username"],
            "full_name": user["full_name"],
            "role": user["role"],
            "department_code": user["department_code"],
            "district_code": user["district_code"],
            "permissions": ROLE_PERMISSIONS.get(user["role"], []),
        },
    }


class DemoRoleLoginRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=32)


@router.post("/auth/demo-login", tags=["Auth"])
def demo_role_login(body: DemoRoleLoginRequest, request: Request) -> Dict[str, Any]:
    """Controlled demo-role sign-in (only active when CIVIC_PULSE_DEMO_MODE=1; zero passwords in client JS)."""
    if not DEMO_MODE_ENABLED:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Demo quick-login is disabled.")
    _enforce_rate_limit(request, "auth_demo_login", max_requests=40, window_sec=60)
    if body.username not in DEMO_USERNAMES:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Unknown demo account")

    with db_session() as conn:
        user = conn.execute("SELECT * FROM users WHERE username = ? AND is_active = 1", (body.username,)).fetchone()
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Demo account inactive")
        token = create_access_token(
            {
                "sub": user["username"],
                "full_name": user["full_name"],
                "role": user["role"],
                "department_code": user["department_code"],
                "district_code": user["district_code"],
            }
        )
        log_audit(
            conn,
            actor_username=user["username"],
            actor_role=user["role"],
            action="DEMO_ROLE_LOGIN",
            resource_type="auth",
            resource_id=user["username"],
            details={"district_code": user["district_code"]},
            ip_address=get_client_ip(request),
        )
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "username": user["username"],
            "full_name": user["full_name"],
            "role": user["role"],
            "department_code": user["department_code"],
            "district_code": user["district_code"],
            "permissions": ROLE_PERMISSIONS.get(user["role"], []),
        },
    }


@router.get("/auth/me", tags=["Auth"])
def get_me(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    return user


class DemoSignupRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=32, pattern="^[a-zA-Z0-9_]+$")
    full_name: str = Field(..., min_length=2, max_length=80)
    password: str = Field(..., min_length=6, max_length=64)
    department_code: Optional[str] = "PHE"
    district_code: Optional[str] = "BPL"


@router.post("/auth/signup", tags=["Auth"])
def demo_signup(body: DemoSignupRequest, request: Request) -> Dict[str, Any]:
    """Public demo signup always assigns the low-privilege 'analyst' role server-side."""
    from datetime import datetime, timezone

    _enforce_rate_limit(request, "auth_signup", max_requests=15, window_sec=60)
    assigned_role = "analyst"
    with db_session() as conn:
        existing = conn.execute("SELECT id FROM users WHERE username = ?", (body.username,)).fetchone()
        if existing:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already exists")

        now_iso = datetime.now(timezone.utc).isoformat()
        pw_hash = hash_password(body.password)
        conn.execute(
            """
            INSERT INTO users (username, full_name, role, department_code, district_code, password_hash, is_active, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (body.username, body.full_name, assigned_role, body.department_code, body.district_code, pw_hash, now_iso),
        )
        token = create_access_token(
            {
                "sub": body.username,
                "full_name": body.full_name,
                "role": assigned_role,
                "department_code": body.department_code,
                "district_code": body.district_code,
            }
        )
        log_audit(
            conn,
            actor_username=body.username,
            actor_role=assigned_role,
            action="DEMO_USER_SIGNUP",
            resource_type="auth",
            resource_id=body.username,
            details={"role": assigned_role, "district_code": body.district_code},
            ip_address=get_client_ip(request),
        )
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "username": body.username,
            "full_name": body.full_name,
            "role": assigned_role,
            "department_code": body.department_code,
            "district_code": body.district_code,
            "permissions": ROLE_PERMISSIONS.get(assigned_role, []),
        },
    }


@router.get("/system/provenance", tags=["Governance"])
def system_provenance() -> Dict[str, Any]:
    return {
        "app_name": APP_NAME,
        "version": APP_VERSION,
        "provenance_notice": PROVENANCE_NOTICE,
        "governance_policies": GOVERNANCE_POLICIES,
        "is_official_government_system": False,
        "persistence_mode": "SQLITE_EPHEMERAL_SERVERLESS" if IS_SERVERLESS else "SQLITE_LOCAL_WAL",
        "persistence_note": (
            "Serverless demo uses ephemeral /tmp SQLite seeded deterministically on cold start; "
            "mutations do not persist across container recycling."
            if IS_SERVERLESS
            else "Local SQLite WAL persistence active."
        ),
        "demo_accounts": [
            {"username": "collector_bpl", "role": "collector"},
            {"username": "phe_officer", "role": "dept_officer"},
            {"username": "field_eng_klr", "role": "field_engineer"},
            {"username": "policy_analyst", "role": "analyst"},
            {"username": "gov_auditor", "role": "auditor"},
        ],
    }


# ---------- Module 7: Command Intelligence Centre ----------

@router.get("/command/overview", tags=["Command Intelligence Centre"])
def command_overview(
    district_code: str = Query("ALL"),
    department_code: str = Query("ALL"),
    days: int = Query(30, ge=7, le=90),
    _user: Dict[str, Any] = Depends(get_optional_user),
) -> Dict[str, Any]:
    return get_command_overview(district_code=district_code, department_code=department_code, days=days)


@router.get("/command/search", tags=["Command Intelligence Centre"])
def command_search(q: str = Query(..., min_length=2), _user: Dict[str, Any] = Depends(get_optional_user)) -> Dict[str, Any]:
    return global_search(q)


@router.get("/command/notifications", tags=["Command Intelligence Centre"])
def command_notifications(_user: Dict[str, Any] = Depends(get_optional_user)) -> List[Dict[str, Any]]:
    return get_notifications()


# ---------- Grievances & Multilingual NLP Clustering ----------

@router.get("/grievances/clusters", tags=["Grievance Intelligence"])
def grievance_clusters(
    district_code: str = Query("ALL"),
    department_code: str = Query("ALL"),
    _user: Dict[str, Any] = Depends(get_optional_user),
) -> Dict[str, Any]:
    return analyze_grievance_clusters(district_code=district_code, department_code=department_code)


@router.post("/ingestion/csv", tags=["Data Ingestion"])
def import_csv(
    body: CsvImportRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["collector", "dept_officer"])),
) -> Dict[str, Any]:
    _enforce_rate_limit(request, "ingestion", max_requests=20, window_sec=60)
    try:
        return ingest_csv_data(
            dataset_type=body.dataset_type,
            csv_content=body.csv_content,
            provenance_label=body.provenance_label,
            actor_username=user["username"],
            actor_role=user["role"],
            ip_address=get_client_ip(request),
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


# ---------- Module 1: Civic Root-Cause Graph ----------

@router.get("/root-cause/graph", tags=["Civic Root-Cause Graph"])
def root_cause_graph(
    district_code: str = Query("BPL"),
    block_code: str = Query("BPL-KLR"),
    department_code: str = Query("PHE"),
    _user: Dict[str, Any] = Depends(get_optional_user),
) -> Dict[str, Any]:
    return get_root_cause_graph(district_code=district_code, block_code=block_code, department_code=department_code)


@router.post("/root-cause/hypotheses/{hypothesis_id}/review", tags=["Civic Root-Cause Graph"])
def review_root_cause_hypothesis(
    hypothesis_id: str,
    body: HypothesisReviewRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["collector", "dept_officer"])),
) -> Dict[str, Any]:
    try:
        return review_hypothesis(
            hypothesis_id=hypothesis_id,
            decision=body.decision,
            officer_notes=body.officer_notes,
            amended_title=body.amended_title,
            actor_username=user["username"],
            actor_role=user["role"],
            ip_address=get_client_ip(request),
        )
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


# ---------- Module 2: Service Failure Digital Twin ----------

@router.get("/digital-twin/district/{district_code}", tags=["Service Failure Digital Twin"])
def digital_twin_district(
    district_code: str,
    _user: Dict[str, Any] = Depends(get_optional_user),
) -> Dict[str, Any]:
    return get_district_digital_twin(district_code=district_code)


@router.post("/digital-twin/simulate-cascade", tags=["Service Failure Digital Twin"])
def digital_twin_cascade(
    body: CascadeRequest,
    _user: Dict[str, Any] = Depends(get_optional_user),
) -> Dict[str, Any]:
    try:
        return simulate_failure_cascade(
            district_code=body.district_code,
            trigger_asset_id=body.trigger_asset_id,
            severity_drop=body.severity_drop,
        )
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))


# ---------- Module 3: Complaint Debt Predictor ----------

@router.get("/forecast/complaint-debt", tags=["Complaint Debt Predictor"])
def complaint_debt_forecast(
    district_code: str = Query("BPL"),
    block_code: str = Query("BPL-KLR"),
    department_code: str = Query("PHE"),
    horizon_days: int = Query(14, ge=3, le=30),
    _user: Dict[str, Any] = Depends(get_optional_user),
) -> Dict[str, Any]:
    return forecast_complaint_debt(
        district_code=district_code,
        block_code=block_code,
        department_code=department_code,
        horizon_days=horizon_days,
    )


# ---------- Module 4: What-If Intervention Lab ----------

@router.get("/what-if/catalog", tags=["What-If Intervention Lab"])
def what_if_catalog() -> Dict[str, Any]:
    return {"catalog": INTERVENTION_CATALOG}


@router.get("/what-if/compare", tags=["What-If Intervention Lab"])
def what_if_compare(
    district_code: str = Query("BPL"),
    block_code: str = Query("BPL-KLR"),
    department_code: str = Query("PHE"),
    horizon_days: int = Query(14, ge=3, le=30),
    _user: Dict[str, Any] = Depends(get_optional_user),
) -> Dict[str, Any]:
    return compare_preset_scenarios(
        district_code=district_code,
        block_code=block_code,
        department_code=department_code,
        horizon_days=horizon_days,
    )


@router.post("/what-if/simulate", tags=["What-If Intervention Lab"])
def what_if_simulate(
    body: WhatIfRequest,
    request: Request,
    user: Dict[str, Any] = Depends(get_optional_user),
) -> Dict[str, Any]:
    if body.save_scenario:
        if user["username"] == "demo_viewer":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Sign in as an authorized officer or analyst to save scenarios.",
            )
        if "simulate:what_if" not in user.get("permissions", []):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your role does not have permission to save What-If scenarios.",
            )
    try:
        return run_what_if_simulation(
            district_code=body.district_code,
            block_code=body.block_code,
            department_code=body.department_code,
            intervention_type=body.intervention_type,
            horizon_days=body.horizon_days,
            intensity_multiplier=body.intensity_multiplier,
            custom_name=body.custom_name,
            hypothesis_id=body.hypothesis_id,
            save_scenario=body.save_scenario,
            actor_username=user["username"],
            actor_role=user["role"],
            ip_address=get_client_ip(request),
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.get("/what-if/scenarios", tags=["What-If Intervention Lab"])
def what_if_scenarios(
    district_code: str = Query("ALL"),
    _user: Dict[str, Any] = Depends(get_optional_user),
) -> List[Dict[str, Any]]:
    return list_saved_scenarios(district_code=district_code)


@router.post("/what-if/scenarios/{scenario_id}/promote", tags=["What-If Intervention Lab"])
def what_if_promote(
    scenario_id: str,
    body: PromoteScenarioRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["collector", "dept_officer"])),
) -> Dict[str, Any]:
    try:
        return promote_scenario_to_ledger(
            scenario_id=scenario_id,
            responsible_role=body.responsible_role,
            actor_username=user["username"],
            actor_role=user["role"],
            ip_address=get_client_ip(request),
        )
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))


# ---------- Module 5: Evidence-Backed AI Investigator ----------

@router.post("/investigator/run", tags=["Evidence-Backed AI Investigator"])
def investigator_run(
    body: InvestigatorRequest,
    _user: Dict[str, Any] = Depends(get_optional_user),
) -> Dict[str, Any]:
    return run_multi_agent_investigation(
        district_code=body.district_code,
        block_code=body.block_code,
        department_code=body.department_code,
    )


# ---------- Module 6: Intervention Impact Ledger ----------

@router.get("/ledger/interventions", tags=["Intervention Impact Ledger"])
def ledger_list(
    district_code: str = Query("ALL"),
    department_code: str = Query("ALL"),
    _user: Dict[str, Any] = Depends(get_optional_user),
) -> List[Dict[str, Any]]:
    return list_interventions(district_code=district_code, department_code=department_code)


@router.post("/ledger/interventions/{intervention_id}/approve", tags=["Intervention Impact Ledger"])
def ledger_approve(
    intervention_id: str,
    body: ApproveInterventionRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["collector"])),
) -> Dict[str, Any]:
    try:
        return approve_intervention(
            intervention_id=intervention_id,
            approve=body.approve,
            notes=body.notes,
            actor_username=user["username"],
            actor_role=user["role"],
            ip_address=get_client_ip(request),
        )
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.post("/ledger/interventions/{intervention_id}/observe", tags=["Intervention Impact Ledger"])
def ledger_observe(
    intervention_id: str,
    body: ObservationRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["collector", "dept_officer", "field_engineer"])),
) -> Dict[str, Any]:
    try:
        return record_post_observation(
            intervention_id=intervention_id,
            observation_mode=body.observation_mode,
            custom_post_metrics=body.custom_post_metrics,
            actor_username=user["username"],
            actor_role=user["role"],
            ip_address=get_client_ip(request),
        )
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.post("/ledger/interventions/{intervention_id}/feedback", tags=["Intervention Impact Ledger"])
def ledger_feedback(
    intervention_id: str,
    body: FeedbackRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["collector", "dept_officer", "field_engineer"])),
) -> Dict[str, Any]:
    try:
        return add_officer_feedback(
            intervention_id=intervention_id,
            feedback=body.feedback,
            actor_username=user["username"],
            actor_role=user["role"],
            ip_address=get_client_ip(request),
        )
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))


# ---------- Audit Log ----------

@router.get("/audit/logs", tags=["Governance"])
def audit_logs(
    limit: int = Query(50, ge=1, le=200),
    user: Dict[str, Any] = Depends(get_optional_user),
) -> List[Dict[str, Any]]:
    with db_session() as conn:
        rows = conn.execute("SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
    parsed = [parse_json_fields(r, ["details"]) for r in rows]
    if "read:audit" not in user.get("permissions", []):
        for item in parsed:
            item["ip_address"] = "redacted"
    return parsed


# ---------- Feature 1 & 2: Cross-Dept Domino & Silent Failures ----------

class DominoDecisionRequest(BaseModel):
    decision: str = Field(..., pattern="^(validated|rejected)$")
    officer_notes: str = Field(..., min_length=3, max_length=500)


@router.get("/domino/dependencies", tags=["Domino & Silent Failure"])
def api_domino_dependencies(district_code: str = Query("BPL")) -> Dict[str, Any]:
    return get_domino_dependencies(district_code=district_code)


@router.post("/domino/dependencies/{dep_id}/review", tags=["Domino & Silent Failure"])
def api_domino_review(
    dep_id: str,
    body: DominoDecisionRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["collector", "dept_officer"])),
) -> Dict[str, Any]:
    try:
        return validate_domino_dependency(
            dep_id, body.decision, body.officer_notes, user["username"], user["role"], get_client_ip(request)
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/silent-failures", tags=["Domino & Silent Failure"])
def api_silent_failures(district_code: str = Query("ALL")) -> Dict[str, Any]:
    return detect_silent_failures(district_code=district_code)


# ---------- Feature 3, 6 & 15: Time Machine, Failure DNA & Civic Memory ----------

@router.get("/time-machine", tags=["Time Machine & DNA"])
def api_time_machine(
    district_code: str = Query("BPL"),
    block_code: str = Query("BPL-KLR"),
    department_code: str = Query("PHE"),
    split_days: int = Query(15, ge=5, le=30),
) -> Dict[str, Any]:
    return get_time_machine_view(district_code, block_code, department_code, split_days)


class DnaReviewRequest(BaseModel):
    decision: str = Field(..., pattern="^(verified|corrected|rejected)$")


@router.get("/failure-dna/match", tags=["Time Machine & DNA"])
def api_failure_dna(
    district_code: str = Query("BPL"),
    block_code: str = Query("BPL-KLR"),
    department_code: str = Query("PHE"),
) -> Dict[str, Any]:
    return match_failure_dna(district_code, block_code, department_code)


@router.post("/failure-dna/{sig_id}/review", tags=["Time Machine & DNA"])
def api_failure_dna_review(
    sig_id: str,
    body: DnaReviewRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["collector", "dept_officer"])),
) -> Dict[str, Any]:
    try:
        return review_failure_dna(sig_id, body.decision, user["username"], user["role"], get_client_ip(request))
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/civic-memory", tags=["Time Machine & DNA"])
def api_civic_memory(q: str = Query(""), department_code: str = Query("ALL")) -> Dict[str, Any]:
    return query_civic_memory(q, department_code)


class MemoryValidateRequest(BaseModel):
    is_contradicted: bool = False


@router.post("/civic-memory/{mem_id}/validate", tags=["Time Machine & DNA"])
def api_civic_memory_validate(
    mem_id: str,
    body: MemoryValidateRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["collector", "dept_officer", "auditor"])),
) -> Dict[str, Any]:
    try:
        return validate_civic_memory(mem_id, body.is_contradicted, user["username"], user["role"], get_client_ip(request))
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


# ---------- Feature 5, 9 & 11: Resource Allocation, Policy Simulator & Reality Checker ----------

class ResourcePlanRequest(BaseModel):
    district_code: str = "ALL"
    department_code: str = "ALL"
    budget_limit_inr: float = Field(1500000.0, ge=100000.0, le=50000000.0)
    technician_pool: int = Field(12, ge=1, le=200)
    strategy: str = Field("risk_first", pattern="^(risk_first|cost_efficiency|balanced)$")


@router.post("/resources/allocate", tags=["Planning & Policy"])
def api_resource_allocate(body: ResourcePlanRequest) -> Dict[str, Any]:
    return compute_resource_allocation(
        body.district_code, body.department_code, body.budget_limit_inr, body.technician_pool, body.strategy
    )


@router.post("/resources/approve", tags=["Planning & Policy"])
def api_resource_approve(
    body: ResourcePlanRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["collector", "dept_officer"])),
) -> Dict[str, Any]:
    return approve_resource_allocation(
        body.district_code, body.department_code, body.budget_limit_inr,
        body.technician_pool, body.strategy, user["username"], user["role"], get_client_ip(request),
    )


class PolicySimRequest(BaseModel):
    department_code: str = "PHE"
    new_sla_days: int = Field(5, ge=1, le=30)
    staffing_change_pct: float = Field(15.0, ge=-50.0, le=100.0)
    budget_change_pct: float = Field(10.0, ge=-50.0, le=100.0)


@router.post("/policy/simulate", tags=["Planning & Policy"])
def api_policy_simulate(body: PolicySimRequest) -> Dict[str, Any]:
    return simulate_policy_impact(body.department_code, body.new_sla_days, body.staffing_change_pct, body.budget_change_pct)


@router.get("/policy/reality-check", tags=["Planning & Policy"])
def api_policy_reality_check(department_code: str = Query("ALL")) -> Dict[str, Any]:
    return check_policy_reality(department_code)


# ---------- Feature 10, 13 & 14: Jan-Signal Voice, Early Warning Alerts & Privacy Guardian ----------

class VoiceSubmitRequest(BaseModel):
    district_code: str = "BPL"
    block_code: str = "BPL-KLR"
    department_code: str = "PHE"
    language: str = Field("hi", pattern="^(hi|en)$")
    transcript_text: str = Field(..., min_length=5, max_length=2000)
    consent_granted: bool = True
    retention_days: int = Field(30, ge=7, le=90)


class VoiceCorrectRequest(BaseModel):
    corrected_text: str = Field(..., min_length=5, max_length=2000)


@router.get("/jan-signal/voice", tags=["Jan-Signal & Alerts"])
def api_voice_list(district_code: str = Query("ALL")) -> Dict[str, Any]:
    return list_voice_signals(district_code)


@router.post("/jan-signal/voice", tags=["Jan-Signal & Alerts"])
def api_voice_submit(body: VoiceSubmitRequest, request: Request) -> Dict[str, Any]:
    _enforce_rate_limit(request, "voice", max_requests=30, window_sec=60)
    try:
        return submit_voice_signal(
            body.district_code, body.block_code, body.department_code,
            body.language, body.transcript_text, body.consent_granted, body.retention_days,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.patch("/jan-signal/voice/{sig_id}", tags=["Jan-Signal & Alerts"])
def api_voice_correct(
    sig_id: str,
    body: VoiceCorrectRequest,
    user: Dict[str, Any] = Depends(require_roles(["collector", "dept_officer", "analyst"])),
) -> Dict[str, Any]:
    try:
        return update_voice_transcript(sig_id, body.corrected_text, user["username"], user["role"])
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


class AlertUpdateRequest(BaseModel):
    status: str = Field(..., pattern="^(acknowledged|escalated|closed)$")
    assigned_to: Optional[str] = None


@router.get("/alerts", tags=["Jan-Signal & Alerts"])
def api_alerts_list(district_code: str = Query("ALL")) -> Dict[str, Any]:
    return list_early_warning_alerts(district_code)


@router.post("/alerts/{alert_id}/update", tags=["Jan-Signal & Alerts"])
def api_alerts_update(
    alert_id: str,
    body: AlertUpdateRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["collector", "dept_officer", "field_engineer"])),
) -> Dict[str, Any]:
    try:
        return update_alert_status(
            alert_id, body.status, body.assigned_to, user["username"], user["role"], get_client_ip(request)
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


class PrivacyScanRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=5000)


@router.get("/privacy/report", tags=["Governance"])
def api_privacy_report() -> Dict[str, Any]:
    return get_privacy_guardian_report()


@router.post("/privacy/scan", tags=["Governance"])
def api_privacy_scan(body: PrivacyScanRequest) -> Dict[str, Any]:
    return scan_text_for_privacy(body.text)
