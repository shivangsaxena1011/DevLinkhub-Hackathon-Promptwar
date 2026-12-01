# CIVIC PULSE

**Live Deployed Demo:**
- **Next.js Command Centre Frontend:** https://frontend-dun-delta-zzbb3bjpkv.vercel.app
- **FastAPI Backend & OpenAPI Docs:** https://backend-beryl-pi.vercel.app/docs

**Tagline:** *Don't just resolve complaints. Eliminate the reasons they happen.*  
**Product:** Government Service Failure Intelligence, Root-Cause Discovery, and Preventive Intervention Platform (Madhya Pradesh Demonstration).

> **Important Provenance & Governance Disclaimer:** CIVIC PULSE is an independent civic-technology engineering demonstration populated with clearly labelled synthetic datasets (`SYNTHETIC_DEMO`). It is **not** officially integrated with, endorsed by, or connected to live Government of Madhya Pradesh infrastructure, CM Helpline 181, or CPGRAMS.

---

## Submission Overview (Challenge Requirements)

### Chosen Vertical
**Public Service Management & Civic Governance (P1 — Grievance Root-Cause Intelligence and Repeat-Complaint Prevention)** for Madhya Pradesh (CM Helpline 181 / Line Departments: Water Supply, Energy, Public Health, Food & PDS).

### Approach and Logic
Instead of building another ticket classifier or complaint portal, CIVIC PULSE connects **bilingual citizen grievances (Hindi + English)** with **cross-departmental operational signals** (booster pump downtime, 33kV feeder outages, overdue maintenance, staff shortages, SLA breaches) to:
1. **Separate correlation from causation** via lagged Pearson cross-correlation and competing root-cause hypotheses with supporting, contradicting, and missing evidence.
2. **Model cascading infrastructure dependencies** via a Service Failure Digital Twin (e.g., Feeder → Booster Pump → Overhead Tank → Wards & PHC).
3. **Forecast future complaint surges** using chronological expanding-window Ridge regression (zero future data leakage) with 80%/95% uncertainty bands.
4. **Simulate counterfactual interventions** (250-run Monte Carlo What-If Lab) and **verify real post-intervention impact** via Difference-in-Differences (DiD) against a matched control block (`BPL-ARE`), with human officer approval required for every action.

### How the Solution Works
- **Backend (`backend/`):** Modular FastAPI service with HMAC-SHA256 JWT + PBKDF2 authentication, 5-role RBAC, automatic regex/heuristic PII redaction at ingestion, lightweight bilingual TF-IDF + SVD clustering (<50 MB RAM), 6-agent evidence-grounded AI Investigator, and zero-setup SQLite WAL storage (with full PostgreSQL + PostGIS schema in `backend/db/schema_postgis.sql`).
- **Frontend (`frontend/`):** Next.js + TypeScript + Tailwind CSS dashboard featuring Recharts analytics, React Flow causal graphs, global search, district/block/department/time filters, mobile-responsive navigation, and ARIA-labelled controls. Also includes a zero-install embedded UI served directly at `/` by FastAPI.

### Assumptions Made
- **Synthetic Data (`SYNTHETIC_DEMO`):** Because live CM Helpline 181 and departmental SCADA logs are not publicly accessible, the platform seeds deterministic, clearly labelled synthetic data with 4 planted ground-truth failure patterns (Bhopal water supply, Indore power, Gwalior PDS, Jabalpur health).
- **Local-First Efficiency:** Defaults to SQLite WAL and lightweight scikit-learn TF-IDF + SVD embeddings so the entire stack runs under ~100 MB RAM on any standard laptop or free-tier cloud container without paid LLM APIs.
- **Human-in-the-Loop Governance:** No autonomous government actions or automated adverse decisions against citizens/officers; every intervention requires explicit `collector` approval.

### Evaluation Focus Highlights
- **Code Quality:** Cleanly separated `core/`, `db/`, `ml/`, `services/`, `api/` layers in Python and typed React components in TypeScript (`tsc --noEmit` verified).
- **Security:** PBKDF2-SHA256 password hashing, constant-time HMAC JWT verification, 5-role RBAC, automatic PII scrubbing, immutable audit logs, security response headers, and patched `next@14.2.35`.
- **Efficiency:** <1 MB repository footprint, <100 MB runtime RAM, zero paid API dependencies.
- **Testing:** 10 automated unit, integration, and 12-step E2E workflow tests in `backend/tests/test_civic_pulse.py`.
- **Accessibility:** Semantic landmarks, skip-to-content link, `aria-label` & `aria-current` attributes, keyboard `focus-visible` rings, `aria-live` status updates, and mobile navigation bar.

---

## Quick Start (Normal Windows Laptop — Zero Heavy Models or Docker Required)

### 1. Run Backend + Zero-Install Command Intelligence Centre UI (<100 MB RAM)
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate      # On macOS/Linux: source .venv/bin/activate
pip install fastapi uvicorn pydantic python-multipart numpy pandas scipy httpx
uvicorn app.main:app --reload --port 8000
```
- Open **http://localhost:8000** for the live Dark Navy & Teal Command Intelligence Centre.
- Open **http://localhost:8000/docs** for interactive OpenAPI / Swagger documentation.
- The backend automatically initializes SQLite WAL storage and seeds the deterministic Madhya Pradesh synthetic dataset with 4 planted ground-truth patterns.

### 2. Run Full Next.js + TypeScript + Tailwind + Recharts + Leaflet + React Flow Frontend
```bash
cd frontend
npm install
npm run dev
```
- Open **http://localhost:3000** (connects to FastAPI at `http://localhost:8000/api/v1`).

### 3. Run Automated Unit, Integration & 12-Step E2E Demo Tests
```bash
cd backend
python -m unittest discover -s tests -v
# Or with pytest: pytest -v
```

### 4. Production Stack (PostgreSQL 16 + PostGIS 3.4 via Docker Compose)
```bash
cp .env.example .env
docker compose up --build
```
The full PostGIS spatial schema is in `backend/db/schema_postgis.sql` and SQLAlchemy 2.0 ORM models are in `backend/app/db/orm.py`. (Note: The default runtime uses zero-setup SQLite WAL via `backend/app/db/database.py` for instant local & hackathon cloud deployment.)

---

## Hackathon Deployment Guide (Free / Fast Cloud Hosting)

### Option A: Deploy Backend + Embedded UI on Render.com (Fastest — 1 Service)
1. Push this repository to GitHub.
2. On [Render](https://render.com), click **New → Blueprint** (it auto-detects `render.yaml`) or **New → Web Service**:
   - **Root Directory:** `backend`
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Env Vars:** `CIVIC_PULSE_JWT_SECRET` (random string), `CIVIC_PULSE_LLM_PROVIDER=local_grounded`
3. Your live API + embedded Command Centre UI will be live at `https://<your-service>.onrender.com/` and Swagger docs at `/docs`.

### Option B: Deploy Full Next.js Frontend on Vercel
1. On [Vercel](https://vercel.com), import the same GitHub repository:
   - **Root Directory:** `frontend`
   - **Environment Variable:** `NEXT_PUBLIC_API_URL=https://<your-render-backend>.onrender.com/api/v1`
2. Deploy — Vercel will build and host the full Next.js + Recharts + React Flow dashboard.

---

## Demo Accounts (Password for all: `demo123`)

| Username | Role | Key Permissions |
| :--- | :--- | :--- |
| `collector_bpl` | `collector` | Full read, hypothesis review, What-If save/promote, **Intervention Approval**, CSV import, Audit Log |
| `phe_officer` | `dept_officer` | Departmental read, hypothesis review, What-If save/promote, post-observation entry, CSV import |
| `field_eng_klr` | `field_engineer` | Read, field post-observation entry & officer feedback |
| `policy_analyst` | `analyst` | Read, What-If simulation, 6-Agent AI Investigator |
| `gov_auditor` | `auditor` | Read-only access across all ledgers & immutable Audit Logs |

---

## 12-Step Flagship Demo Walkthrough (Bhopal Irregular Water Supply)
1. Open **Command Intelligence Centre** filtered to **Bhopal (`BPL`)** and **PHE (`Water Supply`)** — observe Kolar Road (`BPL-KLR`) flagged as `CRITICAL` while matched control area Arera Colony (`BPL-ARE`) remains `STABLE`.
2. Sign in as **PHE Officer** (`phe_officer`) via the sidebar Role Switcher.
3. Open **Civic Root-Cause Graph** — inspect cross-correlations (`pump_downtime r=0.91`, `power_outage r=0.76` vs. `staff_shortage` distractor `r=0.02`), review supporting/contradicting/missing evidence, and **Accept** `HYP-BPL-KLR-01`.
4. Open **Service Failure Digital Twin** — click **Simulate Downstream Cascade** on `33kV Kolar Feeder #7` to trace propagation across Booster Pump #4, Overhead Tank `OHT-KLR-02`, Wards 80–83, Kolar PHC, and Bairagarh relay.
5. Open **Complaint Debt Predictor** — inspect the 14-day risk forecast, chronological expanding-window MAE/RMSE/MAPE, 95% uncertainty band, and feature attributions.
6. Open **6-Agent AI Investigator** — run all 6 specialized evidence-backed agents with database record-ID citations.
7. Open **What-If Intervention Lab** — compare **Pump Repair** vs. **Backup Deployment** vs. **Combined Package** (P10–P90 Monte Carlo bounds, cost, risks, assumptions), then **Save & Promote** the Combined Package to the Ledger.
8. Switch role to **Collector** (`collector_bpl`), open **Intervention Impact Ledger**, and **Approve** the proposed intervention.
9. Click **Ingest Post-Observation (Improved Outcome Demo)** (or No-Impact Demo) to compute the Difference-in-Differences (DiD) evaluation against control area `BPL-ARE` and inspect the **Immutable Audit Log**.

---

## Documentation
- Full PRD, System Architecture, Competitor Differentiation (CPGRAMS / IGMS 2.0 / MP CM Helpline 181), PostGIS Schema, AI/ML Pipeline, and Security Threat Model: `docs/ARCHITECTURE.md`.
