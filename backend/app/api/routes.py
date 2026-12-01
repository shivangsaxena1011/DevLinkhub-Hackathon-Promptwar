"""CIVIC PULSE REST API v1 — All 7 Core Intelligence Modules + Auth, CSV Import, and Audit Log."""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field

from app.core.config import APP_NAME, APP_VERSION, GOVERNANCE_POLICIES, PROVENANCE_NOTICE
from app.core.security import (
    ROLE_PERMISSIONS,
    create_access_token,
    get_client_ip,
    get_current_user,
    get_optional_user,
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
from app.services.simulator import (
    INTERVENTION_CATALOG,
    compare_preset_scenarios,
    list_saved_scenarios,
    promote_scenario_to_ledger,
    run_what_if_simulation,
)

router = APIRouter(prefix="/api/v1")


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


@router.get("/auth/me", tags=["Auth"])
def get_me(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    return user


@router.get("/system/provenance", tags=["Governance"])
def system_provenance() -> Dict[str, Any]:
    return {
        "app_name": APP_NAME,
        "version": APP_VERSION,
        "provenance_notice": PROVENANCE_NOTICE,
        "governance_policies": GOVERNANCE_POLICIES,
        "is_official_government_system": False,
        "demo_accounts": [
            {"username": "collector_bpl", "role": "collector", "password_hint": "demo123"},
            {"username": "phe_officer", "role": "dept_officer", "password_hint": "demo123"},
            {"username": "field_eng_klr", "role": "field_engineer", "password_hint": "demo123"},
            {"username": "policy_analyst", "role": "analyst", "password_hint": "demo123"},
            {"username": "gov_auditor", "role": "auditor", "password_hint": "demo123"},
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
    if body.save_scenario and user["username"] == "demo_viewer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sign in as an authorized officer or analyst to save scenarios.",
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
    _user: Dict[str, Any] = Depends(get_optional_user),
) -> List[Dict[str, Any]]:
    with db_session() as conn:
        rows = conn.execute("SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
    return [parse_json_fields(r, ["details"]) for r in rows]
