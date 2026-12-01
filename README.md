# CIVIC PULSE

**Government Service Failure Intelligence, Root-Cause Discovery & Preventive Intervention Platform**

> *"Don't just resolve complaints. Eliminate the reasons they happen."*

[![Live Frontend](https://img.shields.io/badge/Live%20Demo-Vercel%20Frontend-0D9488?style=for-the-badge)](https://devlinkhub-hackathon-promptwar.vercel.app)
[![FastAPI Docs](https://img.shields.io/badge/API%20Docs-Swagger%20UI-1E293B?style=for-the-badge)](https://backend-beryl-pi.vercel.app/docs)

---

## Hackathon Context

- **Event:** DevLinkhub Hackathon — Promptwar
- **Challenge Vertical:** **P1 — Grievance Root-Cause Intelligence and Repeat-Complaint Prevention**
- **Target Domain:** Public Service Management & Civic Governance (Madhya Pradesh — CM Helpline 181 & Line Departments: Water Supply, Power, Public Health, Food & PDS)

> **Governance & Provenance Notice:** CIVIC PULSE is an independent civic-technology engineering demonstration populated with clearly labelled synthetic datasets (`SYNTHETIC_DEMO`). It is **not** officially integrated with, endorsed by, or connected to live Government of Madhya Pradesh infrastructure, CM Helpline 181, or CPGRAMS.

---

## Why CIVIC PULSE? (Problem & Approach)

Existing grievance portals already classify tickets and flag duplicates, yet repeat complaints persist because **reactive ticket closure does not fix the underlying operational failure**.

CIVIC PULSE shifts governance from *complaint handling* to **proactive failure prevention** by linking bilingual citizen grievances (Hindi & English) with cross-departmental operational signals:

1. **Cross-Signal Linkage:** Connects complaint spikes with booster pump downtime, 33kV feeder outages, overdue maintenance logs, staff shortages, and SLA breaches.
2. **Correlation vs. Causation Separation:** Computes lagged Pearson cross-correlations (`lag 0..1` days) and surfaces competing hypotheses with supporting, contradicting, and missing evidence.
3. **Zero-Leakage Forecasting:** Uses chronological expanding-window Ridge regression to forecast 14-day **Complaint Debt** with 80%/95% uncertainty bands.
4. **Counterfactual Simulation & Closed-Loop Verification:** Lets officers compare intervention packages via 250-run Monte Carlo simulations, obtain human Collector approval, and verify real post-intervention impact using **Difference-in-Differences (DiD)** against a matched control area.

---

## Core Features (7 Integrated Modules)

| Module | What It Does |
| :--- | :--- |
| **1. Command Intelligence Centre** | District/block/department/time filtering, KPI cards, daily Grievance vs. Operational Signal trends, departmental reliability scores, and privacy-preserving hotspot rankings. |
| **2. Civic Root-Cause Graph** | Interactive React Flow causal-candidate graph linking operational signals to hypotheses and grievance clusters, with officer **Accept / Reject / Amend** workflow. |
| **3. Service Failure Digital Twin** | Models physical & service dependencies (e.g., `33kV Feeder → Booster Pump → Overhead Tank → Wards & PHC`) to simulate multi-hop downstream failure cascades. |
| **4. Complaint Debt Predictor** | Forecasts emerging complaint surges using time-validated lag features, feature attributions, data-quality scoring, and early-warning triggers. |
| **5. What-If Intervention Lab** | Flagship counterfactual simulator comparing **Infrastructure Repair**, **Backup Deployment**, **Staff Augmentation**, **Schedule & SMS**, and **Combined Packages** with P10–P90 bounds and cost estimates. |
| **6. 8-Agent AI Investigation Room** | Orchestrates 8 specialized agents (*Grievance Pattern, Operational Signal, Root Cause, Service Rules & SLA, Intervention Planner, Outcome Verification, Geographic Intelligence, Economic Impact*) with cross-agent disagreement detection, facts vs. hypotheses separation, and 1-click **Export Brief**. |
| **7. Intervention Impact Ledger** | Enforces human-in-the-loop Collector approval, tracks budgets/timelines, evaluates post-intervention outcomes via DiD against control blocks, and logs every action in an immutable **Audit Log**. |

### Advanced Intelligence & Governance Capabilities (15 Integrated Features)

1. **Cross-Department Domino Effect Detector** — Maps `ENERGY → PHE → HEALTH` and `ENERGY → FOOD` cascades with officer Validate/Reject review.
2. **Silent Failure Detector** — Flags blocks with >=2 operational degradation signals and low complaint volume without assuming low complaints alone mean poor access.
3. **Grievance Time Machine** — Baseline vs. recent period comparison with animated timeline replay.
4. **Counterfactual Decision Engine** — Multi-scenario What-If comparison with P10–P90 uncertainty, positive/negative consequences, and **Bilingual Citizen SMS/WhatsApp Preview**.
5. **Smart Resource Allocation Engine** — Optimizes technician & budget deployment under real constraints (`Risk-First`, `Cost-Efficiency`, `Balanced`) with officer approval.
6. **Failure DNA Signature Engine** — Cosine-similarity matching against historical failure fingerprints with reusable solution recommendations.
7. **8-Agent Government Investigation Room** — DB-persisted multi-agent reports with explicit disagreement detection.
8. **Intervention Success Auditor** — Difference-in-Differences outcome verification against matched control areas (completion never auto-marks success).
9. **Policy Impact Simulator** — Models SLA deadline, staffing %, and budget % changes with capacity-overload warnings.
10. **Jan-Signal Voice Community Intelligence** — Consent-gated Hindi/English voice transcript intake with automatic PII redaction and 30-day retention.
11. **Policy-to-Ground Reality Checker** — Compares official service charters against observed SLA compliance & flags outdated policies.
12. **Prediction Confidence & Model Disagreement Engine** — Compares Signal-Aware Ridge vs. Moving-Average baseline and flags distribution shifts.
13. **Early Warning Broadcast System** — Deduplicated severity alerts with Acknowledge / Escalate / Close workflow.
14. **Privacy Guardian AI** — Live PII/LLM-leakage scanner, block-level aggregation, and privacy audit reporting.
15. **Civic Learning Memory** — Searchable institutional knowledge base of verified root causes and measured outcomes.
16. **Civic Operations Control Room UI, Leaflet Geo-Map, 60s Demo Tour & Light/Dark Theme** — Light-mode-first institutional control room organized into 5 primary sections (**Overview**, **Root Cause & Infrastructure**, **Forecast & Simulation**, **Interventions**, **Governance**), compact top-header RBAC role menu, custom **Demo Sign Up** (`POST /api/v1/auth/signup`), Read-Only Demo Explorer mode, session persistence, toggleable Leaflet asset map, keyboard-accessible focus-trapped modals, and responsive mobile navigation.

---

## How the Solution Works

```
Citizen Grievances (Hindi/English) ──► PII Redaction & Bilingual TF-IDF/SVD Clustering
                                                   │
Operational Signals (Pump/Power/SLA) ──────────────┼──► Lagged Cross-Correlation & Root-Cause Graph
                                                   │
Infrastructure Dependency Graph ───────────────────┼──► Digital Twin Cascade & 14-Day Ridge Forecast
                                                   │
Officer Decision (Human-in-the-Loop) ──────────────┴──► What-If Monte Carlo Lab ──► Impact Ledger (DiD)
```

### Tech Stack & Hardening
- **Frontend:** Next.js 14 (strict zero-`any` TypeScript, route-level `next/dynamic` lazy loading), Tailwind CSS (light-first institutional palette + optional dark mode), Recharts, React Flow, Leaflet, and Lucide Icons.
- **Backend:** Python FastAPI, Pydantic v2, indexed SQLite WAL with `GROUP BY` aggregations (eliminating N+1 hot-path queries) for local/serverless runtime + PostgreSQL 16 / PostGIS 3.4 schema (`backend/db/schema_postgis.sql`).
- **AI / ML:** Pure-NumPy multilingual TF-IDF + SVD embeddings, agglomerative clustering, near-duplicate detection, zero-leakage expanding-window Ridge regression, and deterministic SHA-256-seeded 250-run Monte Carlo simulation (<100 MB RAM, zero paid API keys).
- **Security & Governance:** PBKDF2-SHA256 password hashing, constant-time HMAC-SHA256 JWT auth (fail-fast secret enforcement on Vercel serverless), 5-role RBAC (`collector`, `dept_officer`, `field_engineer`, `analyst`, `auditor`), public signup role pinned to `analyst`, demo login toggle (`DEMO_MODE_ENABLED`), sliding-window IP rate limiting on auth & ingestion routes, strict CORS allowlists, path-conditional `Content-Security-Policy` headers, automatic PII scrubbing, and role-gated immutable audit logs.

---

## Live Demo & Interactive Walkthrough

- **Web Application:** https://devlinkhub-hackathon-promptwar.vercel.app
- **API & Swagger Docs:** https://backend-beryl-pi.vercel.app/docs

### Demo Accounts (Quick Role Login via Sign-In Gate, Password: `demo123`, or create a custom analyst account via **Demo Sign Up**)
| Username | Role | Key Permissions |
| :--- | :--- | :--- |
| `collector_bpl` | `collector` | Full read, hypothesis review, What-If promote, **Intervention Approval**, CSV import, Audit Log |
| `phe_officer` | `dept_officer` | Departmental read, hypothesis review, What-If promote, post-observation entry, CSV import |
| `field_eng_klr` | `field_engineer` | Read, field post-observation entry & officer feedback |
| `policy_analyst` | `analyst` | Read, What-If simulation, 8-Agent AI Investigator |
| `gov_auditor` | `auditor` | Read-only access across all ledgers & immutable Audit Logs |

### Flagship Scenario: Bhopal Irregular Water Supply
1. In **Overview**, filter to **Bhopal (`BPL`)** and **PHE (Water)** — observe **Kolar Road (`BPL-KLR`)** flagged `CRITICAL` while matched control area **Arera Colony (`BPL-ARE`)** remains `STABLE`.
2. Switch role to **PHE Officer** via the top-header Role Menu.
3. Open **Root Cause & Infrastructure -> Root-Cause Graph** — inspect `pump_downtime` (`r > 0.70`) and `power_outage` vs. the `staff_shortage` distractor (`r < 0.25`), then **Accept** `HYP-BPL-KLR-01`.
4. Open **Root Cause & Infrastructure -> Infrastructure Digital Twin** — click **Simulate Downstream Cascade** on `33kV Kolar Feeder #7` to trace propagation to Booster Pump #4, Overhead Tank `OHT-KLR-02`, and Kolar PHC.
5. Open **Forecast & Simulation -> Complaint Debt Predictor** & **Interventions -> 8-Agent AI Investigator** — review the 14-day forecast, feature attributions, and 8-agent evidence-cited synthesis.
6. Open **Forecast & Simulation -> What-If Lab** — compare intervention scenarios, run **Save & Promote** on the Combined Package.
7. Switch role to **Collector**, open **Interventions -> Intervention Impact Ledger**, **Approve** the intervention, and run **Ingest Post-Observation** to view the Difference-in-Differences verdict.

---

## Assumptions Made

- **Synthetic Ground-Truth Data (`SYNTHETIC_DEMO`):** Live CM Helpline 181 and departmental SCADA logs are not publicly accessible; deterministic synthetic datasets with 4 planted failure patterns (Bhopal water, Indore power, Gwalior PDS, Jabalpur health) are used for reproducible demonstration and testing.
- **Zero-Paid-API Efficiency:** Designed to run under ~100 MB RAM using pure-NumPy ML pipelines and SQLite WAL (with optional PostgreSQL/PostGIS and `sentence-transformers` support).
- **Human-in-the-Loop Governance:** No autonomous government actions or automated adverse decisions against citizens or officers; every intervention requires explicit `collector` approval.

---

## Verification, CI & Documentation

- **Backend Automated Tests (`backend/tests/test_civic_pulse.py`):** 16 unit, security, RBAC, validation, and end-to-end integration tests (`python -m unittest discover -s tests -v`).
- **Frontend Verification:** Strict TypeScript (`npx tsc --noEmit`), ESLint (`npm run lint`), Vitest + React Testing Library unit/component suite (`npm test` in `frontend/`), and production Next.js build (`npm run build`).
- **Continuous Integration:** Automated GitHub Actions workflow in `.github/workflows/ci.yml` running backend unittest + frontend typecheck, lint, tests, and production build on every push and pull request.
- **Architecture & Threat Model:** Full PRD, competitor comparison (CPGRAMS / IGMS 2.0 / CM Helpline 181), PostGIS schema, and security model in `docs/ARCHITECTURE.md`.
