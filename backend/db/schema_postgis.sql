-- CIVIC PULSE: Production PostgreSQL 16 + PostGIS 3.4 Schema
-- Clearly distinguishes synthetic demonstration records from authorized operational imports.

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(64) UNIQUE NOT NULL,
    full_name VARCHAR(128) NOT NULL,
    role VARCHAR(32) NOT NULL CHECK (role IN ('collector', 'dept_officer', 'field_engineer', 'analyst', 'auditor')),
    department_code VARCHAR(32),
    district_code VARCHAR(32),
    password_hash TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS departments (
    code VARCHAR(32) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    service_domain VARCHAR(64) NOT NULL,
    sla_target_days INTEGER NOT NULL DEFAULT 7,
    official_rule_reference TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS locations (
    id SERIAL PRIMARY KEY,
    district_code VARCHAR(32) NOT NULL,
    district_name VARCHAR(64) NOT NULL,
    block_code VARCHAR(32) UNIQUE NOT NULL,
    block_name VARCHAR(64) NOT NULL,
    ward_cluster VARCHAR(64) NOT NULL,
    population_est INTEGER NOT NULL,
    centroid_lat DOUBLE PRECISION NOT NULL,
    centroid_lon DOUBLE PRECISION NOT NULL,
    geom GEOMETRY(Point, 4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(centroid_lon, centroid_lat), 4326)) STORED,
    is_control_area BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_locations_geom ON locations USING GIST (geom);

CREATE TABLE IF NOT EXISTS infrastructure_assets (
    id VARCHAR(64) PRIMARY KEY,
    asset_code VARCHAR(64) UNIQUE NOT NULL,
    name VARCHAR(128) NOT NULL,
    asset_type VARCHAR(48) NOT NULL,
    district_code VARCHAR(32) NOT NULL,
    block_code VARCHAR(32) NOT NULL REFERENCES locations(block_code),
    department_code VARCHAR(32) NOT NULL REFERENCES departments(code),
    lat DOUBLE PRECISION NOT NULL,
    lon DOUBLE PRECISION NOT NULL,
    geom GEOMETRY(Point, 4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(lon, lat), 4326)) STORED,
    status VARCHAR(32) NOT NULL CHECK (status IN ('operational', 'degraded', 'failed', 'maintenance')),
    health_score DOUBLE PRECISION NOT NULL CHECK (health_score BETWEEN 0 AND 100),
    capacity_utilization DOUBLE PRECISION NOT NULL,
    last_maintenance_at TIMESTAMPTZ,
    depends_on_asset_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    data_provenance VARCHAR(32) NOT NULL DEFAULT 'SYNTHETIC_DEMO'
);

CREATE INDEX IF NOT EXISTS idx_assets_geom ON infrastructure_assets USING GIST (geom);

CREATE TABLE IF NOT EXISTS grievances (
    id VARCHAR(64) PRIMARY KEY,
    external_ref VARCHAR(64),
    submitted_at TIMESTAMPTZ NOT NULL,
    district_code VARCHAR(32) NOT NULL,
    block_code VARCHAR(32) NOT NULL REFERENCES locations(block_code),
    department_code VARCHAR(32) NOT NULL REFERENCES departments(code),
    service_type VARCHAR(64) NOT NULL,
    language VARCHAR(16) NOT NULL CHECK (language IN ('hi', 'en', 'mixed')),
    raw_text_redacted TEXT NOT NULL,
    pii_redacted_count INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL,
    is_repeat BOOLEAN NOT NULL DEFAULT FALSE,
    is_reopened BOOLEAN NOT NULL DEFAULT FALSE,
    sla_violated BOOLEAN NOT NULL DEFAULT FALSE,
    cluster_id VARCHAR(64),
    duplicate_of_id VARCHAR(64),
    data_provenance VARCHAR(32) NOT NULL DEFAULT 'SYNTHETIC_DEMO'
);

CREATE INDEX IF NOT EXISTS idx_grievances_dist_time ON grievances (district_code, block_code, submitted_at);

CREATE TABLE IF NOT EXISTS operational_signals (
    id VARCHAR(64) PRIMARY KEY,
    recorded_at TIMESTAMPTZ NOT NULL,
    district_code VARCHAR(32) NOT NULL,
    block_code VARCHAR(32) NOT NULL REFERENCES locations(block_code),
    department_code VARCHAR(32) NOT NULL REFERENCES departments(code),
    asset_id VARCHAR(64),
    signal_type VARCHAR(48) NOT NULL,
    severity DOUBLE PRECISION NOT NULL CHECK (severity BETWEEN 0 AND 1),
    duration_hours DOUBLE PRECISION NOT NULL DEFAULT 0,
    metric_value DOUBLE PRECISION,
    metric_unit VARCHAR(32),
    summary TEXT NOT NULL,
    data_provenance VARCHAR(32) NOT NULL DEFAULT 'SYNTHETIC_DEMO'
);

CREATE INDEX IF NOT EXISTS idx_signals_dist_time ON operational_signals (district_code, block_code, recorded_at);

CREATE TABLE IF NOT EXISTS root_cause_hypotheses (
    id VARCHAR(64) PRIMARY KEY,
    cluster_key VARCHAR(128) NOT NULL,
    district_code VARCHAR(32) NOT NULL,
    block_code VARCHAR(32) NOT NULL,
    department_code VARCHAR(32) NOT NULL,
    title VARCHAR(256) NOT NULL,
    description TEXT NOT NULL,
    causal_status VARCHAR(48) NOT NULL,
    confidence_score DOUBLE PRECISION NOT NULL,
    supporting_evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
    contradicting_evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
    missing_evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
    investigation_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
    officer_status VARCHAR(32) NOT NULL DEFAULT 'pending',
    officer_notes TEXT,
    reviewed_by VARCHAR(64),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS intervention_scenarios (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(256) NOT NULL,
    district_code VARCHAR(32) NOT NULL,
    block_code VARCHAR(32) NOT NULL,
    department_code VARCHAR(32) NOT NULL,
    hypothesis_id VARCHAR(64),
    intervention_type VARCHAR(64) NOT NULL,
    parameters JSONB NOT NULL DEFAULT '{}'::jsonb,
    baseline_projection JSONB NOT NULL DEFAULT '{}'::jsonb,
    scenario_projection JSONB NOT NULL DEFAULT '{}'::jsonb,
    estimated_cost_inr DOUBLE PRECISION NOT NULL DEFAULT 0,
    uncertainty_bounds JSONB NOT NULL DEFAULT '{}'::jsonb,
    assumptions JSONB NOT NULL DEFAULT '[]'::jsonb,
    risks JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_by VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS intervention_ledger (
    id VARCHAR(64) PRIMARY KEY,
    scenario_id VARCHAR(64),
    title VARCHAR(256) NOT NULL,
    department_code VARCHAR(32) NOT NULL,
    district_code VARCHAR(32) NOT NULL,
    block_code VARCHAR(32) NOT NULL,
    control_block_code VARCHAR(32),
    service_type VARCHAR(64) NOT NULL,
    responsible_role VARCHAR(64) NOT NULL,
    resources_allocated TEXT NOT NULL,
    estimated_cost_inr DOUBLE PRECISION NOT NULL DEFAULT 0,
    planned_start DATE NOT NULL,
    planned_end DATE NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'proposed',
    approved_by VARCHAR(64),
    approved_at TIMESTAMPTZ,
    pre_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
    post_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
    control_pre_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
    control_post_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
    outcome_verdict VARCHAR(64) DEFAULT 'PENDING_OBSERVATION',
    officer_feedback TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actor_username VARCHAR(64) NOT NULL,
    actor_role VARCHAR(32) NOT NULL,
    action VARCHAR(64) NOT NULL,
    resource_type VARCHAR(64) NOT NULL,
    resource_id VARCHAR(64),
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address VARCHAR(64)
);
