export interface UserSession {
  username: string;
  full_name: string;
  role: "collector" | "dept_officer" | "field_engineer" | "analyst" | "auditor";
  department_code?: string | null;
  district_code?: string | null;
  permissions: string[];
}

export interface Hotspot {
  district_code: string;
  district_name: string;
  block_code: string;
  block_name: string;
  ward_cluster: string;
  population_est: number;
  centroid_lat: number;
  centroid_lon: number;
  is_control_area: number;
  grievance_count: number;
  repeat_count: number;
  sla_violations: number;
  signal_count: number;
  avg_signal_severity: number;
  risk_score: number;
  risk_tier: "CRITICAL" | "ELEVATED" | "STABLE";
}

export interface CommandOverview {
  provenance_notice: string;
  districts: { district_code: string; district_name: string }[];
  departments: { code: string; name: string }[];
  kpis: {
    total_grievances: number;
    repeat_rate_pct: number;
    sla_violation_rate_pct: number;
    pii_redacted_tokens: number;
    operational_signals: number;
    total_outage_hours: number;
    pending_hypotheses: number;
    interventions_by_status: Record<string, number>;
  };
  hotspots: Hotspot[];
  departmental_reliability: {
    code: string;
    name: string;
    service_domain: string;
    sla_target_days: number;
    grievances: number;
    sla_violations: number;
    repeats: number;
    operational_alerts: number;
    reliability_index: number;
  }[];
  historical_trends: {
    date: string;
    grievances: number;
    sla_violations: number;
    signals: number;
  }[];
}

export interface Hypothesis {
  id: string;
  title: string;
  description: string;
  causal_status: string;
  confidence_score: number;
  supporting_evidence: string[];
  contradicting_evidence: string[];
  missing_evidence: string[];
  investigation_steps: string[];
  officer_status: "pending" | "accepted" | "rejected" | "amended";
  officer_notes?: string | null;
  reviewed_by?: string | null;
}

export interface RootCauseGraphResponse {
  district_code: string;
  block_code: string;
  location_label: string;
  department_code: string;
  department_name: string;
  epistemic_warning: string;
  signal_correlations: Record<
    string,
    {
      event_count: number;
      pearson_r_lag0: number;
      pearson_r_lag1: number;
      epistemic_label: string;
    }
  >;
  hypotheses: Hypothesis[];
  graph: {
    nodes: { id: string; type: string; position: { x: number; y: number }; data: Record<string, unknown> }[];
    edges: { id: string; source: string; target: string; label: string; animated?: boolean }[];
  };
}

export interface WhatIfResult {
  id: string;
  name: string;
  intervention_type: string;
  simulation_notice: string;
  estimated_cost_inr: number;
  resources_required: string;
  summary_metrics: {
    baseline_total_grievances: number;
    scenario_p50_total_grievances: number;
    estimated_prevented_grievances_p50: number;
    estimated_reduction_pct_p50: number;
    uncertainty_prevented_p10_to_p90: [number, number];
    estimated_cost_per_prevented_grievance_inr: number;
  };
  daily_comparison: {
    date: string;
    baseline_grievances: number;
    scenario_p50: number;
    scenario_p10: number;
    scenario_p90: number;
  }[];
  assumptions: string[];
  risks: string[];
  citizen_sms_preview?: { hi: string; en: string };
  saved: boolean;
}

export interface WhatIfComparison {
  simulation_notice: string;
  scenarios: WhatIfResult[];
}

export interface InfrastructureAsset {
  id: string;
  asset_code: string;
  name: string;
  asset_type: string;
  block_code: string;
  department_code: string;
  lat: number;
  lon: number;
  status: string;
  health_score: number;
  capacity_utilization: number;
  depends_on_asset_ids: string[];
}

export interface DigitalTwinData {
  district_code: string;
  simulation_disclaimer: string;
  assets: InfrastructureAsset[];
  dependency_edges: { id: string; source: string; target: string }[];
}

export interface NotificationItem {
  id: string;
  severity: string;
  category: string;
  title: string;
  detail: string;
  block_code?: string;
}

export interface SearchResults {
  query?: string;
  error?: boolean;
  hypotheses: { id: string; title: string; block_code: string; officer_status: string }[];
  assets: { id: string; asset_code: string; name: string; block_code: string; district_code: string; status: string }[];
  grievances: { id: string; raw_text_redacted: string; block_code: string; department_code: string }[];
}

export interface AuditLogEntry {
  id: number;
  timestamp: string;
  actor_username: string;
  actor_role: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
}

export interface InterventionItem {
  id: string;
  title: string;
  block_code: string;
  control_block_code?: string | null;
  responsible_role: string;
  estimated_cost_inr: number;
  planned_start: string;
  planned_end: string;
  status: string;
  outcome_verdict: string;
  pre_metrics?: Record<string, number | string>;
  post_metrics?: Record<string, number | string>;
  did_evaluation?: { explanation: string } | null;
}

export interface InvestigatorAgentOutput {
  agent: string;
  status: string;
  confidence: number;
  summary: string;
  evidence_refs?: string[];
}

export interface InvestigatorData {
  investigation_id: string;
  llm_provider: string;
  overall_confidence: number;
  orchestrator_synthesis: string;
  disagreements?: string[];
  agents: InvestigatorAgentOutput[];
}

export interface FailureDnaSignature {
  id: string;
  name: string;
  similarity_score: number;
  verified_root_cause: string;
  recommended_intervention: string;
}

export interface FailureDnaResponse {
  matched_signatures?: FailureDnaSignature[];
}

export interface CivicMemoryItem {
  id: string;
  title: string;
  measured_outcome: string;
  applicability_notes: string;
}

export interface CivicMemoryResponse {
  memories?: CivicMemoryItem[];
}

export interface ForecastHistoryPoint {
  date: string;
  actual_grievances: number;
}

export interface ForecastFuturePoint {
  date: string;
  predicted_grievances: number;
  upper_95: number;
  lower_95: number;
}

export interface ForecastFeatureExplanation {
  feature: string;
  contribution_share_pct: number;
  latest_value: number | string;
  coefficient: number;
  direction: string;
}

export interface EarlyWarningSignal {
  severity: string;
  signal: string;
  detail: string;
}

export interface ForecastData {
  disclaimer: string;
  horizon_days: number;
  projected_complaint_debt_total: number;
  risk_tier: string;
  validation: {
    mae: number;
    rmse: number;
    mape_pct: number;
  };
  data_quality: {
    score: number;
    status: string;
  };
  early_warning_signals: EarlyWarningSignal[];
  model_comparison?: {
    confidence_note: string;
    disagreement_status: string;
    model_disagreement_pct: number;
    ridge_signal_aware_total: number;
    moving_average_baseline_total: number;
    distribution_shift_flag: boolean;
  };
  history: ForecastHistoryPoint[];
  forecast: ForecastFuturePoint[];
  feature_explanations: ForecastFeatureExplanation[];
}

export interface CascadeAffectedAsset {
  asset_id: string;
  cascade_hop: number;
  name: string;
  estimated_service_degradation_pct: number;
  block_code: string;
  projected_health_score: number;
}

export interface CascadeSimulationResult {
  estimated_exposed_population: number;
  affected_departments: string[];
  affected_assets: CascadeAffectedAsset[];
}

export interface DominoDependency {
  id: string;
  source_dept: string;
  target_dept: string;
  confidence: number;
  validation_status: string;
  mechanism: string;
  alternative_explanation: string;
}

export interface DominoDependenciesResponse {
  dependencies?: DominoDependency[];
}

export interface SilentFailureCandidate {
  block_code: string;
  block_name: string;
  district_code: string;
  severity_score: number;
  degraded_assets_count: number;
  operational_signals_count: number;
  grievances_per_10k: number;
  uncertainty_note: string;
}

export interface SilentFailuresResponse {
  guardrail?: string;
  silent_failure_candidates?: SilentFailureCandidate[];
}

export interface BroadcastAlertItem {
  id: string;
  title: string;
  severity: string;
  status: string;
  explanation: string;
}

export interface VoiceSignalItem {
  id: string;
  extracted_issue: string;
  pii_tokens_redacted: number;
  corrected_transcript_redacted: string;
}

export interface ResourceAllocationItem {
  block_code: string;
  block_name: string;
  district_code: string;
  funded: boolean;
  recommended_action: string;
  estimated_cost_inr: number;
  technicians_assigned: number;
  expected_complaint_reduction_pct: number;
}

export interface ResourceAllocationPlan {
  allocations: ResourceAllocationItem[];
}

export interface PolicySimulationResult {
  baseline: { observed_sla_breach_pct: number };
  projected: {
    projected_sla_breach_pct: number;
    capacity_status: string;
    capacity_warning: string;
  };
}

export interface PolicyComplianceReport {
  standard_id: string;
  department_code: string;
  official_sla_days: number;
  deviation_tier: string;
  observed_compliance_pct: number;
  required_procedure: string;
  source_document: string;
  is_outdated_policy?: boolean;
}

export interface PolicyRealityResponse {
  compliance_reports?: PolicyComplianceReport[];
}
