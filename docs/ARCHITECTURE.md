# CIVIC PULSE — System Architecture, PRD & Competitor Differentiation

> **Tagline:** *Don't just resolve complaints. Eliminate the reasons they happen.*  
> **Product:** Government Service Failure Intelligence, Root-Cause Discovery, and Preventive Intervention Platform (Madhya Pradesh Demonstration)  
> **Disclaimer:** This platform is an independent civic-technology engineering demonstration using clearly labelled synthetic datasets. It is **not** officially integrated with, endorsed by, or connected to live Government of Madhya Pradesh infrastructure, CM Helpline 181, or CPGRAMS.

---

## 1. Product Requirements Document (PRD)

### 1.1 Problem Statement
Public grievance redressal portals across India process tens of millions of citizen complaints annually. While ticketing, routing, and basic AI categorization have reduced average ticket disposal times, departments remain trapped in a **reactive closure loop**: individual complaints are closed without eliminating the underlying operational breakdowns (pump downtime, feeder trips, deferred maintenance, staffing shortages, or SLA bottlenecks) that generate recurring surges of citizen grievances.

### 1.2 Vision & Mission
**CIVIC PULSE** shifts public administration from *reactive grievance disposal* to *proactive service-failure intelligence*. By linking aggregated citizen grievance patterns (in Hindi and English) with cross-departmental operational signals, the platform enables officers to:
1. **Discover** systemic service failures and competing root-cause hypotheses backed by supporting and contradicting evidence.
2. **Model** district-level service dependencies and cascading failure paths in a simulated Service Failure Digital Twin.
3. **Forecast** emerging "complaint debt" (future grievance risk) using time-validated models with explicit uncertainty intervals.
4. **Simulate** preventive interventions in a counterfactual What-If Intervention Lab before committing public funds.
5. **Verify** real-world intervention impact in an audited Intervention Impact Ledger using pre/post and matched control-area comparisons.

### 1.3 Target Personas & RBAC Roles
| Role | Primary Responsibilities | Core Permissions |
| :--- | :--- | :--- |
| **District Collector (`collector`)** | Cross-department oversight, emergency resource allocation, final intervention sign-off | Read all modules, approve/reject interventions, accept/amend root-cause hypotheses, view full audit log |
| **Department Officer (`dept_officer`)** | Departmental service reliability (PHE Water, MPMKVVCL Power, Health, Food & Civil Supplies), scenario simulation | Read departmental data, create What-If scenarios, propose interventions, amend hypotheses, upload validated CSVs |
| **Field Engineer (`field_engineer`)** | Infrastructure inspection, maintenance execution, field verification | Read district/block operational signals, submit field evidence & post-intervention verification observations |
| **Policy Analyst (`analyst`)** | Cross-signal research, forecasting review, AI investigation synthesis | Read anonymized/aggregated analytics, run AI investigations, run forecasts, export sanitized reports |
| **Governance Auditor (`auditor`)** | Compliance verification, PII redaction checks, intervention impact auditing | Read-only access to all ledgers, model provenance, uncertainty metadata, and immutable audit logs |

### 1.4 Hard Governance & Non-Functional Requirements
- **Zero Autonomous Government Actions:** Every intervention requires explicit human officer approval recorded in the audit log.
- **No Automated Adverse Decisions:** The system never scores, penalizes, or triggers disciplinary action against citizens or individual officers.
- **Strict Epistemic Labeling:** Every record, chart, and API response carries explicit provenance tags distinguishing `SYNTHETIC_DEMO`, `OBSERVED_SIGNAL`, `MODEL_FORECAST`, and `HYPOTHETICAL_SIMULATION`.
- **Privacy by Design:** Automatic PII redaction (Indian mobile numbers, Aadhaar-like 12-digit identifiers, emails, personal names) at ingestion; public and analytical maps operate strictly on aggregated block/ward geographies.
- **Windows Laptop Optimization:** Runs locally with <512 MB RAM in lightweight mode (SQLite + scikit-learn multilingual n-gram/SVD embeddings) while supporting full PostgreSQL + PostGIS + `sentence-transformers` deployment.

---

## 2. Novelty & Competitor Differentiation

Existing Indian grievance platforms have made substantial progress in digitization and grievance analytics. **CIVIC PULSE does not claim grievance categorization, repeat detection, semantic clustering, or basic geospatial mapping as novel innovations.**

- **[CPGRAMS](https://pgportal.gov.in/Home/AboutUs) & [DARPG Transformational Reforms](https://www.darpg.gov.in/static/uploads/2025/11/be20dcab98ff13167e35ba2dd4689f5c.pdf):** Provides a 24x7 national grievance portal with role-based access, 21-day/30-day SLA timelines, appeal workflows, spam/repeat/priority flagging, and English/Hindi voice-to-text mobile filing.
- **[IIT Kanpur IGMS 2.0](https://iitk.ac.in/intelligent-grievance-monitoring-system-igms) (Intelligent Grievance Monitoring System):** Upgrades CPGRAMS with AI/ML tabular analysis, spatiotemporal theme filtering, draft letter generation, and grievance-text-driven root-cause dashboards.
- **[Madhya Pradesh CM Helpline 181](https://cmhelpline.mp.gov.in/) ([WhatsApp Chatbot](https://cmhelpline.mp.gov.in/cmhlwhatsapp.aspx) & [4-Level Escalation Guide](https://getnyay.in/directory/cm-helpline-madhya-pradesh)):** Operates a state-wide citizen helpline, web portal, mobile app, and WhatsApp chatbot with a structured 4-level officer escalation ladder (L1–L4, 7 days per level) and citizen satisfaction verification calls.

### Where CIVIC PULSE Differentiates
| Capability Dimension | CPGRAMS / IGMS 2.0 & MP CM Helpline 181 | CIVIC PULSE |
| :--- | :--- | :--- |
| **Primary Unit of Analysis** | Individual citizen grievance ticket & text corpus | **Cross-system operational service failure** linking grievances with pump/power/staff/maintenance/SLA logs |
| **Root-Cause Methodology** | Text clustering & spatiotemporal grievance heatmaps | **Multi-Hypothesis Civic Root-Cause Graph** with supporting vs. contradicting evidence, correlation-vs-causation distinction, missing-evidence flags, and officer adjudication |
| **System Dependency Modeling** | Departmental hierarchy / administrative routing | **Service Failure Digital Twin** modeling physical & operational dependencies (e.g., 33kV feeder -> booster pump -> overhead tank -> downstream wards & PHCs) |
| **Predictive Capability** | Retrospective trend dashboards & priority tagging | **Time-Validated Complaint Debt Predictor** with expanding-window validation, feature attributions, data-quality scores, and 80%/95% uncertainty intervals |
| **Decision Support** | Draft replies & escalation queues | **Counterfactual What-If Intervention Lab** comparing baseline vs. repair, backup, staffing, or combined scenarios with cost, risk, and Monte Carlo uncertainty |
| **Outcome Verification** | Citizen satisfaction callback on single ticket closure | **Intervention Impact Ledger** evaluating pre/post operational & grievance metrics against matched control areas (Difference-in-Differences) |
| **AI Governance** | Black-box or single-prompt classification | **6-Agent Evidence-Backed Investigator** with strict source-ID grounding, explicit missing-data reporting, and zero fabricated rules |

---

## 3. System Architecture

```
+-----------------------------------------------------------------------------------+
|                        FRONTEND: COMMAND INTELLIGENCE CENTRE                      |
|  Next.js 14 (App Router, TypeScript, Tailwind CSS - Dark Navy & Restrained Teal)  |
|  - Recharts (Forecasting, Trends, Counterfactuals)                                |
|  - Leaflet / React-Leaflet (Aggregated District/Block Risk Map & Digital Twin)    |
|  - React Flow (Interactive Civic Root-Cause Graph & Dependency Cascades)          |
|  - Global Search, District/Dept/Time Filters, Role Switcher, Notification Centre  |
+-----------------------------------------+-----------------------------------------+
                                          | HTTPS / JSON (JWT Bearer + RBAC)
+-----------------------------------------v-----------------------------------------+
|                         BACKEND: FASTAPI INTELLIGENCE API                         |
|  Python 3.11 + FastAPI + Pydantic v2 + Modular Service Layer                      |
|  +-----------------------+  +-----------------------+  +-----------------------+  |
|  | Auth, RBAC & Audit    |  | Ingestion & PII       |  | 7 Core Intelligence   |  |
|  | - HMAC-SHA256 JWT     |  |   Redaction Engine    |  |   Service Modules     |  |
|  | - PBKDF2 Password Hash|  | - CSV Schema Validator|  | 1. Root-Cause Graph   |  |
|  | - Immutable Audit Log |  | - Regex+NER PII Scrub |  | 2. Digital Twin       |  |
|  +-----------------------+  +-----------------------+  | 3. Debt Predictor     |  |
|                                                        | 4. What-If Lab        |  |
|  +--------------------------------------------------+  | 5. 6-Agent AI Inv.    |  |
|  | Modular AI/ML Pipeline (Zero Paid API Required)  |  | 6. Impact Ledger      |  |
|  | - Multilingual NLP (Hindi Devanagari + English)  |  | 7. Command Centre     |  |
|  | - Clustering & Near-Duplicate Detection          |  +-----------------------+  |
|  | - Expanding-Window Time-Series Forecaster        |                             |
|  | - Counterfactual Monte Carlo Simulator           |                             |
|  | - Evidence-Grounded Multi-Agent Orchestrator     |                             |
|  +--------------------------------------------------+                             |
+-----------------------------------------+-----------------------------------------+
                                          |
+-----------------------------------------v-----------------------------------------+
|                       DATA & GEOSPATIAL PERSISTENCE LAYER                         |
|  Production: PostgreSQL 16 + PostGIS 3.4 (SQLAlchemy 2.0 + GeoAlchemy2)           |
|  Zero-Setup Local Mode: SQLite 3 (WAL mode + Haversine geospatial indexing)       |
+-----------------------------------------------------------------------------------+
```

---

## 4. Database Schema (PostgreSQL + PostGIS & SQLite Dual Compatibility)

Core relational & geospatial tables (full DDL in `backend/db/schema_postgis.sql` and ORM models in `backend/app/models/orm.py`):

1. **`users`**: `id`, `username`, `full_name`, `role` (`collector`, `dept_officer`, `field_engineer`, `analyst`, `auditor`), `department_code`, `district_code`, `password_hash`, `is_active`, `created_at`.
2. **`locations`**: `id`, `district_code`, `district_name`, `block_code`, `block_name`, `ward_cluster`, `population_est`, `centroid_lat`, `centroid_lon`, `geom GEOMETRY(Point, 4326)` (PostGIS), `is_control_area`.
3. **`departments`**: `code`, `name`, `service_domain`, `sla_target_days`, `official_rule_reference`.
4. **`grievances`**: `id`, `external_ref`, `submitted_at`, `district_code`, `block_code`, `department_code`, `service_type`, `language` (`hi`, `en`, `mixed`), `raw_text_redacted`, `pii_redacted_count`, `status`, `is_repeat`, `is_reopened`, `sla_violated`, `cluster_id`, `duplicate_of_id`, `data_provenance` (`SYNTHETIC_DEMO` | `UPLOADED_CSV`).
5. **`operational_signals`**: `id`, `recorded_at`, `district_code`, `block_code`, `department_code`, `asset_id`, `signal_type` (`pump_downtime`, `power_outage`, `maintenance_overdue`, `staff_shortage`, `sla_breach_batch`, `supply_pressure_drop`, `tanker_dispatch`), `severity` (0–1), `duration_hours`, `metric_value`, `metric_unit`, `summary`, `data_provenance`.
6. **`infrastructure_assets`** (Digital Twin): `id`, `asset_code`, `name`, `asset_type` (`feeder_33kv`, `booster_pump`, `overhead_tank`, `distribution_zone`, `phc_clinic`, `ration_depot`), `district_code`, `block_code`, `department_code`, `lat`, `lon`, `status` (`operational`, `degraded`, `failed`, `maintenance`), `health_score`, `capacity_utilization`, `last_maintenance_at`, `depends_on_asset_ids` (JSONB).
7. **`root_cause_hypotheses`**: `id`, `cluster_key`, `district_code`, `block_code`, `department_code`, `title`, `description`, `causal_status` (`CORRELATION_ONLY`, `PLAUSIBLE_MECHANISM`, `STRONG_OPERATIONAL_LINK`, `CONTRADICTED`), `confidence_score`, `supporting_evidence` (JSONB), `contradicting_evidence` (JSONB), `missing_evidence` (JSONB), `investigation_steps` (JSONB), `officer_status` (`pending`, `accepted`, `rejected`, `amended`), `officer_notes`, `reviewed_by`, `updated_at`.
8. **`intervention_scenarios`** (What-If Lab): `id`, `name`, `district_code`, `block_code`, `department_code`, `hypothesis_id`, `intervention_type`, `parameters` (JSONB), `baseline_projection` (JSONB), `scenario_projection` (JSONB), `estimated_cost_inr`, `uncertainty_bounds` (JSONB), `assumptions` (JSONB), `risks` (JSONB), `created_by`, `created_at`.
9. **`intervention_ledger`** (Impact Ledger): `id`, `scenario_id`, `title`, `department_code`, `district_code`, `block_code`, `control_block_code`, `service_type`, `responsible_role`, `resources_allocated`, `estimated_cost_inr`, `planned_start`, `planned_end`, `status` (`proposed`, `approved`, `in_progress`, `observing`, `verified`, `rejected`), `approved_by`, `approved_at`, `pre_metrics` (JSONB), `post_metrics` (JSONB), `control_pre_metrics` (JSONB), `control_post_metrics` (JSONB), `outcome_verdict`, `officer_feedback`, `updated_at`.
10. **`audit_logs`**: `id`, `timestamp`, `actor_username`, `actor_role`, `action`, `resource_type`, `resource_id`, `details` (JSONB), `ip_address`.

---

## 5. REST API Design (`/api/v1`)

| Module | Method & Endpoint | Purpose |
| :--- | :--- | :--- |
| **Auth** | `POST /api/v1/auth/login`, `GET /api/v1/auth/me` | Authenticate demo/authorized users, issue JWT, return RBAC permissions |
| **Command Centre** | `GET /api/v1/command/overview`, `GET /api/v1/command/search`, `GET /api/v1/command/notifications` | District risk map, hotspots, KPIs, departmental reliability, trends, global search |
| **Grievances & NLP** | `GET /api/v1/grievances/clusters`, `POST /api/v1/ingestion/csv` | Multilingual clustering, near-duplicate detection, validated CSV import with PII redaction |
| **Root-Cause Graph** | `GET /api/v1/root-cause/graph`, `POST /api/v1/root-cause/hypotheses/{id}/review` | Multi-hypothesis causal graph, evidence breakdown, officer Accept/Reject/Amend |
| **Digital Twin** | `GET /api/v1/digital-twin/district/{district_code}`, `POST /api/v1/digital-twin/simulate-cascade` | Asset topology, live-status disclaimer, cascading failure propagation |
| **Complaint Debt** | `GET /api/v1/forecast/complaint-debt` | Time-validated surge forecasts, early warning signals, feature attributions, uncertainty |
| **What-If Lab** | `POST /api/v1/what-if/simulate`, `GET /api/v1/what-if/scenarios`, `POST /api/v1/what-if/scenarios/{id}/promote` | Counterfactual simulation, baseline comparison, save scenario, promote to Ledger |
| **AI Investigator** | `POST /api/v1/investigator/run` | Run 6 specialized evidence-backed agents + orchestrator for a selected hotspot |
| **Impact Ledger** | `GET /api/v1/ledger/interventions`, `POST /api/v1/ledger/interventions/{id}/approve`, `POST /api/v1/ledger/interventions/{id}/observe`, `POST /api/v1/ledger/interventions/{id}/feedback` | Approval workflow, ingest post-intervention observation window, DiD evaluation, feedback |
| **Governance** | `GET /api/v1/audit/logs`, `GET /api/v1/system/provenance` | Immutable audit trail & synthetic/model provenance registry |

---

## 6. AI/ML Pipeline Architecture

1. **Hindi & English Multilingual Text Processing (`backend/app/ml/embeddings.py`):**
   - Unicode NFKC normalization, Devanagari script preservation, bilingual civic synonym normalization (mapping Hindi terms like `नल`, `पानी`, `टंकी`, `बोरवेल`, `बिजली`, `वोल्टेज` alongside English `water`, `pump`, `tank`, `electricity`, `voltage` into a shared semantic concept space).
   - **Pluggable Encoder:** Automatically loads `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` if installed; otherwise executes a lightweight `scikit-learn` word+char TF-IDF + TruncatedSVD + bilingual concept projection pipeline (<40 MB RAM, <0.3s runtime).
2. **Clustering & Near-Duplicate Detection (`backend/app/ml/clustering.py`):**
   - Agglomerative/DBSCAN cosine clustering by `(district, service)` to surface recurring failure clusters.
   - Pairwise cosine similarity (`>= 0.82` within a 7-day window in the same block) flags near-duplicates and repeat complaints without merging distinct incidents.
3. **Cross-Signal Root-Cause Hypothesis Engine (`backend/app/services/root_cause.py`):**
   - Aligns daily grievance time series with operational signals (`pump_downtime`, `power_outage`, `maintenance_overdue`, `staff_shortage`).
   - Computes lagged Pearson cross-correlation (`lag = 0..3 days`), spatial co-occurrence, and temporal precedence (did the operational fault precede the grievance spike?).
   - Generates **multiple competing hypotheses** (e.g., H1: Booster Pump Mechanical Failure + Feeder Voltage Instability; H2: Seasonal Demand Surge Only; H3: Valve Operator Staffing Gap), explicitly attaching supporting evidence IDs, contradicting evidence IDs, missing evidence, and `CORRELATION_ONLY` vs. `STRONG_OPERATIONAL_LINK` labels.
4. **Complaint Debt Predictor (`backend/app/services/forecasting.py`):**
   - Builds strictly causal lag features (`grievances_lag_1..7`, `rolling_mean_7d`, `pump_downtime_lag_1..3`, `power_outage_lag_1..3`, `maintenance_backlog`, `day_of_week`).
   - Uses **expanding-window time-based validation** (training strictly on `t <= T_split`, validating on `T_split + 1 .. T_end`) to prevent any future data leakage.
   - Fits regularized `Ridge` regression + residual quantile estimation to output point forecasts, 80% and 95% prediction intervals, exact feature attributions, and a composite data-quality indicator.
5. **Counterfactual What-If Simulator (`backend/app/services/simulator.py`):**
   - Structural response model parameterized by empirical signal-to-grievance elasticities with 250-run Monte Carlo draws over parameter uncertainty.
   - Compares **Baseline (No Action)** against single and combined interventions (Pump Repair, Backup Tanker + DG Set, Schedule Rebalancing, Temporary Staff, Citizen SMS Alerts), reporting P10/P50/P90 complaint-debt reduction, INR cost, cost-per-prevented-complaint, risks, and explicit model assumptions.
6. **Evidence-Backed Multi-Agent AI Investigator (`backend/app/services/investigator.py`):**
   - Six specialized agents (`GrievancePatternAnalyst`, `OperationalSignalAnalyst`, `RootCauseInvestigator`, `ServiceRulesSLAAnalyst`, `InterventionPlanner`, `OutcomeVerificationAnalyst`) + `InvestigationOrchestrator`.
   - Every finding cites exact database record IDs (`GRV-*`, `SIG-*`, `HYP-*`, `INT-*`). If an operational table or rule is absent for a block, the agent explicitly returns `DATA_UNAVAILABLE` rather than guessing. Modular LLM provider supports deterministic local synthesis (default, zero paid APIs) or optional local Ollama / external LLM endpoints.

---

## 7. Synthetic Data Strategy & Planted Ground-Truth Patterns

Every seeded record is tagged `data_provenance = "SYNTHETIC_DEMO"`. Four documented ground-truth patterns are planted across Madhya Pradesh districts (**Bhopal**, **Indore**, **Gwalior**, **Jabalpur**):

1. **Flagship Demo Scenario — Bhopal (Kolar Road & Bairagarh Blocks): Irregular Water Supply**
   - **Planted Ground Truth:** Starting Day -24, 33kV Feeder `FDR-BPL-07` suffers recurring 4–6 hour voltage drops, triggering thermal cutouts on Booster Pump `PMP-KLR-04` (which already had a 48-day overdue bearing maintenance ticket). Overhead Tank `OHT-KLR-02` drops below 35% pressure, causing a 3.4x surge in bilingual Hindi/English water supply complaints across Kolar Road, with secondary impact on Kolar Primary Health Centre.
   - **Control Area:** `Arera Colony` block (Bhopal) experiences similar summer demand but has a healthy pump and stable feeder, enabling Difference-in-Differences (DiD) verification.
   - **Competing Distractor Hypothesis:** A minor 1-day valve operator absence (weak correlation, contradicted by continued failures after staff return).
2. **Indore (Rau Block): Electricity Transformer Overload & Billing Disputes** — evening peak transformer trips preceding power complaints by 1 day.
3. **Gwalior (Morar Block): PDS Ration Stockout & Biometric Auth Delays** — supply-chain delivery lag + server downtime preceding ration grievances.
4. **Jabalpur (Ranjhi Block): Health Clinic Staff Shortage & Medicine SLA Breaches** — nurse vacancy spike causing maternity/OPD SLA violations.

---

## 8. Security Threat Model & Governance

| Threat Vector | Mitigation Implemented |
| :--- | :--- |
| **Unauthorized Access / Privilege Escalation** | Stateless HMAC-SHA256 JWT tokens with expiration + strict FastAPI role dependency checks (`require_roles(...)`) on every mutating endpoint (hypothesis review, intervention approval, CSV ingestion). |
| **Citizen PII Leakage** | Mandatory regex + heuristic PII scrubber on all ingested grievances (redacting 10-digit Indian phone numbers, 12-digit Aadhaar patterns, emails, and prefixed citizen names) before storage; public/map APIs return only block-level aggregates. |
| **AI Hallucination & Unverified Policy Claims** | Evidence-ID grounding enforcement in all 6 agents; official SLA rules read strictly from the verified `departments` table; missing data surfaced explicitly. |
| **Autonomous / Unaccountable Decisions** | Human-in-the-loop approval gate on `intervention_ledger`; immutable `audit_logs` capturing actor, role, timestamp, action, and payload diff. |
| **SQL Injection & Malformed CSVs** | Parameterized SQL queries across all repository methods; strict Pydantic schema validation, row-count caps, and MIME checks on CSV uploads. |
| **Secrets Exposure** | Environment-variable configuration (`.env.example`) for `JWT_SECRET`, `DATABASE_URL`, and optional LLM keys; no hardcoded production credentials. |

---

## 9. Phased Development Milestones

- **Phase 1 (Complete):** Environment audit, competitor research, PRD, architecture, PostGIS/SQLite schema, API design, AI/ML pipeline, threat model.
- **Phase 2:** Backend foundation, SQLite/PostGIS persistence, JWT auth & RBAC, PII redaction, CSV import, deterministic synthetic seeder with planted ground-truth scenarios.
- **Phase 3:** Multilingual Hindi/English clustering, near-duplicate detection, Civic Root-Cause Graph, Service Failure Digital Twin, and time-validated Complaint Debt Predictor.
- **Phase 4:** Flagship What-If Intervention Lab (counterfactual comparison, Monte Carlo uncertainty, scenario persistence) & 6-Agent Evidence-Backed AI Investigator.
- **Phase 5:** Intervention Impact Ledger (approval workflow, post-intervention observation ingestion, Difference-in-Differences outcome verification, officer feedback).
- **Phase 6:** Next.js + TypeScript + Tailwind CSS Command Intelligence Centre (Recharts, Leaflet, React Flow), live zero-install UI, automated unit & integration tests, Docker/Windows docs, and final packaging.
