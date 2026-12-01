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
  saved: boolean;
}
