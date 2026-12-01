"""Comprehensive Unit, Integration, and End-to-End 12-Step Demo Test Suite for CIVIC PULSE.

Runs cleanly with either `python3 -m unittest discover -s tests -v` or `pytest -v`.
"""

import unittest
from fastapi.testclient import TestClient

from app.core.pii import redact_pii
from app.data.seed import seed_database
from app.main import app


class TestCivicPulsePlatform(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        seed_database(force=True)
        cls.client = TestClient(app)

    def _login(self, username: str) -> dict:
        r = self.client.post("/api/v1/auth/login", json={"username": username, "password": "demo123"})
        self.assertEqual(r.status_code, 200)
        token = r.json()["access_token"]
        return {"Authorization": f"Bearer {token}"}

    def test_01_health_and_static_ui(self) -> None:
        r = self.client.get("/health")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["mode"], "SYNTHETIC_DEMO")

        ui = self.client.get("/")
        self.assertEqual(ui.status_code, 200)
        self.assertIn("CIVIC PULSE", ui.text)

    def test_02_pii_redaction_hindi_and_english(self) -> None:
        raw = "श्री रमेश शर्मा, कॉल 9826012345, Aadhaar 1234 5678 9012, email test@mp.gov.in"
        redacted, count = redact_pii(raw)
        self.assertGreaterEqual(count, 4)
        self.assertNotIn("9826012345", redacted)
        self.assertNotIn("1234 5678 9012", redacted)
        self.assertNotIn("test@mp.gov.in", redacted)
        self.assertIn("[REDACTED_PHONE]", redacted)
        self.assertIn("[REDACTED_GOV_ID]", redacted)
        self.assertIn("[REDACTED_EMAIL]", redacted)

    def test_03_rbac_enforcement(self) -> None:
        # Unauthenticated cannot review hypotheses
        r_unauth = self.client.post(
            "/api/v1/root-cause/hypotheses/HYP-BPL-KLR-01/review",
            json={"decision": "accepted", "officer_notes": "Unauthorized attempt"},
        )
        self.assertEqual(r_unauth.status_code, 401)

        # Analyst cannot review hypotheses (forbidden)
        analyst_hdr = self._login("policy_analyst")
        r_forbid = self.client.post(
            "/api/v1/root-cause/hypotheses/HYP-BPL-KLR-01/review",
            json={"decision": "accepted", "officer_notes": "Analyst attempt"},
            headers=analyst_hdr,
        )
        self.assertEqual(r_forbid.status_code, 403)

    def test_04_multilingual_clustering_and_duplicates(self) -> None:
        r = self.client.get("/api/v1/grievances/clusters?district_code=BPL&department_code=PHE")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertGreater(data["total_analyzed"], 50)
        self.assertGreater(data["near_duplicate_pairs"], 0)
        klr = next(c for c in data["clusters"] if c["block_code"] == "BPL-KLR")
        self.assertIn("hi", klr["languages"])
        self.assertIn("en", klr["languages"])

    def test_05_root_cause_graph_ground_truth_separation(self) -> None:
        r = self.client.get("/api/v1/root-cause/graph?district_code=BPL&block_code=BPL-KLR&department_code=PHE")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        corrs = data["signal_correlations"]
        # Planted ground truth: pump_downtime & power_outage strongly correlate; staff_shortage distractor is weak
        self.assertGreater(corrs["pump_downtime"]["pearson_r_lag0"], 0.70)
        self.assertGreater(corrs["power_outage"]["pearson_r_lag1"], 0.55)
        self.assertLess(corrs["staff_shortage"]["pearson_r_lag0"], 0.25)
        self.assertEqual(len(data["hypotheses"]), 3)

    def test_06_digital_twin_cascading_failure(self) -> None:
        r = self.client.post(
            "/api/v1/digital-twin/simulate-cascade",
            json={"district_code": "BPL", "trigger_asset_id": "AST-FDR-BPL-07", "severity_drop": 0.85},
        )
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertTrue(data["is_hypothetical_simulation"])
        self.assertIn("NOT connected to live", data["simulation_disclaimer"])
        asset_ids = [a["asset_id"] for a in data["affected_assets"]]
        self.assertIn("AST-PMP-KLR-04", asset_ids)
        self.assertIn("AST-OHT-KLR-02", asset_ids)
        self.assertIn("AST-PHC-KLR-01", asset_ids)

    def test_07_complaint_debt_chronological_validation(self) -> None:
        r = self.client.get("/api/v1/forecast/complaint-debt?district_code=BPL&block_code=BPL-KLR&department_code=PHE&horizon_days=14")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(len(data["forecast"]), 14)
        self.assertIn("zero future leakage", data["validation"]["method"].lower())
        self.assertGreater(data["validation"]["train_days"], 10)
        self.assertGreater(data["forecast"][0]["upper_95"], data["forecast"][0]["lower_95"])
        self.assertGreaterEqual(len(data["early_warning_signals"]), 1)

    def test_08_eight_agent_evidence_backed_investigator(self) -> None:
        r = self.client.post(
            "/api/v1/investigator/run",
            json={"district_code": "BPL", "block_code": "BPL-KLR", "department_code": "PHE"},
        )
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(len(data["agents"]), 8)
        self.assertIn("disagreements", data)
        self.assertIn("established_facts", data)
        for agent in data["agents"]:
            self.assertIn("limitations", agent)
            self.assertIn("next_steps", agent)

    def test_09_csv_import_validation_and_pii_redaction(self) -> None:
        collector_hdr = self._login("collector_bpl")
        csv_payload = (
            "submitted_at,district_code,block_code,department_code,service_type,language,text,is_repeat,sla_violated\n"
            "2026-12-01T10:00:00+00:00,BPL,BPL-KLR,PHE,irregular_water_supply,en,\"No water in Kolar. Call 9826055443\",1,1\n"
            "2026-12-01T10:05:00+00:00,BPL,INVALID-BLK,PHE,irregular_water_supply,en,\"Bad block row\",0,0\n"
        )
        r = self.client.post(
            "/api/v1/ingestion/csv",
            json={"dataset_type": "grievances", "csv_content": csv_payload, "provenance_label": "UNIT_TEST_CSV"},
            headers=collector_hdr,
        )
        self.assertEqual(r.status_code, 200)
        res = r.json()
        self.assertEqual(res["rows_inserted"], 1)
        self.assertEqual(res["rows_rejected"], 1)
        self.assertGreaterEqual(res["pii_tokens_redacted"], 1)

    def test_10_end_to_end_12_step_water_supply_demo_workflow(self) -> None:
        """Full E2E verification of the flagship Bhopal Irregular Water Supply demonstration."""
        collector_hdr = self._login("collector_bpl")
        phe_hdr = self._login("phe_officer")

        # Step A: Officer accepts strongest root-cause hypothesis
        r_rev = self.client.post(
            "/api/v1/root-cause/hypotheses/HYP-BPL-KLR-01/review",
            json={"decision": "accepted", "officer_notes": "Confirmed pump bearing wear and feeder voltage drop."},
            headers=phe_hdr,
        )
        self.assertEqual(r_rev.status_code, 200)
        self.assertEqual(r_rev.json()["officer_status"], "accepted")

        # Step B: Officer compares What-If presets and saves Combined Intervention scenario
        r_cmp = self.client.get("/api/v1/what-if/compare?district_code=BPL&block_code=BPL-KLR&department_code=PHE")
        self.assertEqual(r_cmp.status_code, 200)
        self.assertEqual(len(r_cmp.json()["scenarios"]), 3)

        r_sim = self.client.post(
            "/api/v1/what-if/simulate",
            json={
                "district_code": "BPL",
                "block_code": "BPL-KLR",
                "department_code": "PHE",
                "intervention_type": "combined_intervention",
                "horizon_days": 14,
                "save_scenario": True,
            },
            headers=phe_hdr,
        )
        self.assertEqual(r_sim.status_code, 200)
        scn_id = r_sim.json()["id"]
        self.assertTrue(r_sim.json()["saved"])

        # Step C: Promote saved scenario to Intervention Impact Ledger (status = proposed)
        r_prom = self.client.post(
            f"/api/v1/what-if/scenarios/{scn_id}/promote",
            json={"responsible_role": "Executive Engineer (PHE Bhopal)"},
            headers=phe_hdr,
        )
        self.assertEqual(r_prom.status_code, 200)
        int_id = r_prom.json()["id"]
        self.assertEqual(r_prom.json()["status"], "proposed")

        # Step D: PHE Officer CANNOT self-approve (only District Collector can approve)
        r_bad_app = self.client.post(
            f"/api/v1/ledger/interventions/{int_id}/approve",
            json={"approve": True, "notes": "Self-approval attempt"},
            headers=phe_hdr,
        )
        self.assertEqual(r_bad_app.status_code, 403)

        # Step E: District Collector approves intervention
        r_app = self.client.post(
            f"/api/v1/ledger/interventions/{int_id}/approve",
            json={"approve": True, "notes": "Collector sign-off granted for joint PHE-DISCOM work."},
            headers=collector_hdr,
        )
        self.assertEqual(r_app.status_code, 200)
        self.assertEqual(r_app.json()["status"], "approved")

        # Step F: Ingest post-intervention simulated observation window & verify DiD outcome
        r_obs = self.client.post(
            f"/api/v1/ledger/interventions/{int_id}/observe",
            json={"observation_mode": "simulated_success"},
            headers=phe_hdr,
        )
        self.assertEqual(r_obs.status_code, 200)
        obs_data = r_obs.json()
        self.assertEqual(obs_data["status"], "verified")
        self.assertEqual(obs_data["outcome_verdict"], "MEASURABLE_IMPROVEMENT")
        self.assertLess(obs_data["did_evaluation"]["did_net_effect_daily_grievances"], -1.5)

        # Step G: Verify immutable audit log captured the workflow
        r_aud = self.client.get("/api/v1/audit/logs?limit=20", headers=collector_hdr)
        self.assertEqual(r_aud.status_code, 200)
        actions = {a["action"] for a in r_aud.json()}
        self.assertIn("INTERVENTION_APPROVED", actions)
        self.assertIn("RECORD_POST_OBSERVATION", actions)

    def test_11_domino_and_silent_failure_detectors(self) -> None:
        r_dom = self.client.get("/api/v1/domino/dependencies?district_code=BPL")
        self.assertEqual(r_dom.status_code, 200)
        self.assertGreaterEqual(len(r_dom.json()["dependencies"]), 2)

        phe_hdr = self._login("phe_officer")
        r_val = self.client.post(
            "/api/v1/domino/dependencies/DOM-BPL-01/review",
            json={"decision": "validated", "officer_notes": "Verified feeder-to-pump domino link."},
            headers=phe_hdr,
        )
        self.assertEqual(r_val.status_code, 200)
        self.assertEqual(r_val.json()["validation_status"], "validated")

        r_sil = self.client.get("/api/v1/silent-failures?district_code=ALL")
        self.assertEqual(r_sil.status_code, 200)
        self.assertIn("guardrail", r_sil.json())

    def test_12_time_machine_failure_dna_and_civic_memory(self) -> None:
        r_tm = self.client.get("/api/v1/time-machine?district_code=BPL&block_code=BPL-KLR&department_code=PHE")
        self.assertEqual(r_tm.status_code, 200)
        self.assertIn("period_comparison", r_tm.json())
        self.assertGreater(len(r_tm.json()["timeline"]), 5)

        r_dna = self.client.get("/api/v1/failure-dna/match?district_code=BPL&block_code=BPL-KLR&department_code=PHE")
        self.assertEqual(r_dna.status_code, 200)
        self.assertGreaterEqual(r_dna.json()["matched_signatures"][0]["similarity_score"], 0.8)

        r_mem = self.client.get("/api/v1/civic-memory?q=pump")
        self.assertEqual(r_mem.status_code, 200)
        self.assertGreaterEqual(len(r_mem.json()["memories"]), 1)

    def test_13_resource_allocation_policy_sim_and_reality_checker(self) -> None:
        r_res = self.client.post(
            "/api/v1/resources/allocate",
            json={"district_code": "ALL", "department_code": "ALL", "budget_limit_inr": 1000000, "technician_pool": 10, "strategy": "risk_first"},
        )
        self.assertEqual(r_res.status_code, 200)
        self.assertGreaterEqual(r_res.json()["utilization"]["blocks_funded"], 1)

        r_pol = self.client.post(
            "/api/v1/policy/simulate",
            json={"department_code": "PHE", "new_sla_days": 3, "staffing_change_pct": 0, "budget_change_pct": 0},
        )
        self.assertEqual(r_pol.status_code, 200)
        self.assertEqual(r_pol.json()["projected"]["capacity_status"], "OVERLOADED")

        r_real = self.client.get("/api/v1/policy/reality-check?department_code=ALL")
        self.assertEqual(r_real.status_code, 200)
        self.assertEqual(r_real.json()["standards_checked"], 4)

    def test_14_jan_signal_voice_alerts_and_privacy_guardian(self) -> None:
        # Consent required
        r_no_consent = self.client.post(
            "/api/v1/jan-signal/voice",
            json={"district_code": "BPL", "block_code": "BPL-KLR", "department_code": "PHE", "language": "hi", "transcript_text": "कोलार में पानी नहीं आ रहा", "consent_granted": False},
        )
        self.assertEqual(r_no_consent.status_code, 400)

        r_voc = self.client.post(
            "/api/v1/jan-signal/voice",
            json={"district_code": "BPL", "block_code": "BPL-KLR", "department_code": "PHE", "language": "hi", "transcript_text": "कोलार में पानी नहीं आ रहा 9826011223", "consent_granted": True},
        )
        self.assertEqual(r_voc.status_code, 200)
        self.assertNotIn("9826011223", r_voc.json()["raw_transcript_redacted"])

        r_alt = self.client.get("/api/v1/alerts?district_code=BPL")
        self.assertEqual(r_alt.status_code, 200)
        self.assertGreaterEqual(len(r_alt.json()["alerts"]), 1)

        r_priv = self.client.get("/api/v1/privacy/report")
        self.assertEqual(r_priv.status_code, 200)
        self.assertEqual(r_priv.json()["status"], "PROTECTED")

    def test_15_demo_signup_and_rbac_session(self) -> None:
        r_dup = self.client.post(
            "/api/v1/auth/signup",
            json={"username": "collector_bpl", "full_name": "Dup", "password": "password123"},
        )
        self.assertEqual(r_dup.status_code, 409)

        # Even if a client attempts to pass role='collector', server must enforce 'analyst'
        r_new = self.client.post(
            "/api/v1/auth/signup",
            json={"username": "demo_judge_01", "full_name": "Hackathon Judge", "password": "password123", "role": "collector", "district_code": "BPL"},
        )
        self.assertEqual(r_new.status_code, 200)
        data = r_new.json()
        self.assertEqual(data["user"]["role"], "analyst")
        hdr = {"Authorization": f"Bearer {data['access_token']}"}
        # Analyst cannot approve interventions (RBAC 403)
        r_forbid = self.client.post(
            "/api/v1/ledger/interventions/INT-IND-001/approve",
            json={"approve": True, "notes": "Unauthorized analyst attempt"},
            headers=hdr,
        )
        self.assertEqual(r_forbid.status_code, 403)
        # Invalid JWT is rejected with 401
        r_bad_jwt = self.client.get("/api/v1/auth/me", headers={"Authorization": "Bearer invalid.jwt.token"})
        self.assertEqual(r_bad_jwt.status_code, 401)
        # Controlled demo-login works for valid demo accounts and rejects unknown ones
        r_demo = self.client.post("/api/v1/auth/demo-login", json={"username": "phe_officer"})
        self.assertEqual(r_demo.status_code, 200)
        self.assertEqual(r_demo.json()["user"]["role"], "dept_officer")
        r_demo_bad = self.client.post("/api/v1/auth/demo-login", json={"username": "not_a_demo_user"})
        self.assertEqual(r_demo_bad.status_code, 404)
        # Provenance must not expose password hints
        r_prov = self.client.get("/api/v1/system/provenance")
        self.assertEqual(r_prov.status_code, 200)
        self.assertNotIn("password_hint", str(r_prov.json()))

    def test_16_bug_fixes_validation_and_rbac(self) -> None:
        # 1. Whitespace search returns empty lists rather than matching all rows
        r_ws = self.client.get("/api/v1/command/search", params={"q": "  "})
        self.assertEqual(r_ws.status_code, 200)
        self.assertEqual(r_ws.json()["grievances"], [])
        self.assertEqual(r_ws.json()["assets"], [])

        # 2. Civic memory empty match returns []
        r_mem_empty = self.client.get("/api/v1/civic-memory?q=nonexistent_xyz_token")
        self.assertEqual(r_mem_empty.status_code, 200)
        self.assertEqual(r_mem_empty.json()["memories"], [])

        # 3. field_engineer cannot save what-if scenarios (403 RBAC check)
        eng_hdr = self._login("field_eng_klr")
        r_save_forbid = self.client.post(
            "/api/v1/what-if/simulate",
            json={
                "district_code": "BPL",
                "block_code": "BPL-KLR",
                "department_code": "PHE",
                "intervention_type": "combined_intervention",
                "horizon_days": 14,
                "save_scenario": True,
            },
            headers=eng_hdr,
        )
        self.assertEqual(r_save_forbid.status_code, 403)

        # 4. CSV operational_signals short/invalid rows are rejected per-row cleanly without crashing 500
        collector_hdr = self._login("collector_bpl")
        sig_csv = (
            "recorded_at,district_code,block_code,department_code,signal_type,severity,duration_hours,metric_value,summary\n"
            "2026-12-01T08:00:00+00:00,BPL,BPL-KLR,PHE,pump_downtime,0.75,2.5,14.2,Valid row\n"
            "bad-date,BPL,BPL-KLR,PHE,pump_downtime,0.5,1.0,10,Bad date row\n"
            "2026-12-01T09:00:00+00:00,BPL,BPL-KLR,PHE,pump_downtime,0.5,1.0,NOT_A_NUM,Bad metric row\n"
            "2026-12-01T09:30:00+00:00,BPL,BPL-KLR,PHE,pump_downtime\n"
        )
        r_sig_csv = self.client.post(
            "/api/v1/ingestion/csv",
            json={"dataset_type": "operational_signals", "csv_content": sig_csv, "provenance_label": "BUG_FIX_TEST"},
            headers=collector_hdr,
        )
        self.assertEqual(r_sig_csv.status_code, 200)
        self.assertEqual(r_sig_csv.json()["rows_inserted"], 2)
        self.assertEqual(r_sig_csv.json()["rows_rejected"], 2)

        # 5. Audit logs mask IP for unauthenticated callers and reject re-approving verified interventions
        r_aud_anon = self.client.get("/api/v1/audit/logs?limit=5")
        self.assertEqual(r_aud_anon.status_code, 200)
        self.assertTrue(all(item["ip_address"] == "redacted" for item in r_aud_anon.json()))

        interventions = self.client.get("/api/v1/ledger/interventions").json()
        verified_item = next((it for it in interventions if it["status"] == "verified"), None)
        if verified_item:
            r_reapprove = self.client.post(
                f"/api/v1/ledger/interventions/{verified_item['id']}/approve",
                json={"approve": False, "notes": "Should be rejected cleanly"},
                headers=collector_hdr,
            )
            self.assertEqual(r_reapprove.status_code, 400)


if __name__ == "__main__":
    unittest.main()
