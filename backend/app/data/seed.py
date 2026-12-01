import json
import random
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

from app.core.pii import redact_pii
from app.core.security import hash_password
from app.db.database import db_session, init_db, log_audit

# Fixed anchor date so all seeded time-series & demonstrations are 100% deterministic
ANCHOR_DATE = datetime(2026, 12, 1, 9, 0, tzinfo=timezone.utc)

DEMO_USERS = [
    ("collector_bpl", "Dr. Ananya Sharma (Demo Collector)", "collector", None, "BPL", "demo123"),
    ("phe_officer", "Rajesh Verma (Demo PHE Officer)", "dept_officer", "PHE", "BPL", "demo123"),
    ("field_eng_klr", "Vikram Patel (Demo Field Engineer)", "field_engineer", "PHE", "BPL", "demo123"),
    ("policy_analyst", "Meera Nair (Demo Policy Analyst)", "analyst", None, "BPL", "demo123"),
    ("gov_auditor", "Suresh Tiwari (Demo Auditor)", "auditor", None, "BPL", "demo123"),
]

DEPARTMENTS = [
    (
        "PHE",
        "Public Health Engineering (Water Supply)",
        "Water Supply & Pipelines",
        7,
        "MP Lok Seva Guarantee Act (Simulated Demo Reference: 7-day urban/semi-urban drinking water restoration SLA)",
    ),
    (
        "ENERGY",
        "Madhya Pradesh Power Distribution (MPMKVVCL / MPPKVVCL)",
        "Electricity Distribution",
        3,
        "MP Electricity Supply Code (Simulated Demo Reference: 24-72h transformer/feeder restoration SLA)",
    ),
    (
        "HEALTH",
        "Public Health & Family Welfare",
        "Primary Healthcare & PHCs",
        5,
        "MP Public Health Citizen Charter (Simulated Demo Reference: 5-day PHC staffing & medicine continuity SLA)",
    ),
    (
        "FOOD",
        "Food, Civil Supplies & Consumer Protection",
        "PDS Ration Distribution",
        7,
        "NFSA / MP PDS Distribution Guidelines (Simulated Demo Reference: 7-day ration entitlement redressal SLA)",
    ),
]

LOCATIONS = [
    ("BPL", "Bhopal", "BPL-KLR", "Kolar Road", "Wards 80-83 (Aggregated)", 142000, 23.1686, 77.4165, 0),
    ("BPL", "Bhopal", "BPL-BRG", "Bairagarh", "Wards 02-05 (Aggregated)", 98000, 23.2718, 77.3396, 0),
    ("BPL", "Bhopal", "BPL-ARE", "Arera Colony", "Wards 45-48 (Aggregated)", 115000, 23.2145, 77.4344, 1),
    ("IND", "Indore", "IND-RAU", "Rau", "Wards 74-77 (Aggregated)", 128000, 22.6348, 75.8132, 0),
    ("IND", "Indore", "IND-VJN", "Vijay Nagar", "Wards 34-37 (Aggregated)", 135000, 22.7533, 75.8937, 1),
    ("GWL", "Gwalior", "GWL-MOR", "Morar", "Wards 22-26 (Aggregated)", 112000, 26.2248, 78.2215, 0),
    ("GWL", "Gwalior", "GWL-CTC", "City Centre", "Wards 29-31 (Aggregated)", 94000, 26.2089, 78.1872, 1),
    ("JBP", "Jabalpur", "JBP-RNJ", "Ranjhi", "Wards 65-69 (Aggregated)", 106000, 23.2041, 79.9924, 0),
]

INFRASTRUCTURE_ASSETS = [
    # Bhopal Kolar Road Water-Power Dependency Chain (Flagship Demo)
    (
        "AST-FDR-BPL-07",
        "FDR-BPL-07",
        "33kV Kolar Feeder Substation #7",
        "feeder_33kv",
        "BPL",
        "BPL-KLR",
        "ENERGY",
        23.1760,
        77.4110,
        "degraded",
        46.0,
        93.5,
        -62,
        [],
    ),
    (
        "AST-PMP-KLR-04",
        "PMP-KLR-04",
        "Kolar Booster Pump Station #4",
        "booster_pump",
        "BPL",
        "BPL-KLR",
        "PHE",
        23.1712,
        77.4152,
        "failed",
        28.0,
        98.0,
        -48,
        ["AST-FDR-BPL-07"],
    ),
    (
        "AST-OHT-KLR-02",
        "OHT-KLR-02",
        "Kolar Sector-B Overhead Tank (2.5 ML)",
        "overhead_tank",
        "BPL",
        "BPL-KLR",
        "PHE",
        23.1665,
        77.4190,
        "degraded",
        41.0,
        34.0,
        -35,
        ["AST-PMP-KLR-04"],
    ),
    (
        "AST-DIST-KLR-W81",
        "DIST-KLR-W81",
        "Kolar Wards 80-83 Distribution Zone",
        "distribution_zone",
        "BPL",
        "BPL-KLR",
        "PHE",
        23.1620,
        77.4220,
        "degraded",
        38.0,
        36.0,
        -30,
        ["AST-OHT-KLR-02"],
    ),
    (
        "AST-PHC-KLR-01",
        "PHC-KLR-01",
        "Kolar Primary Health Centre",
        "phc_clinic",
        "BPL",
        "BPL-KLR",
        "HEALTH",
        23.1645,
        77.4245,
        "degraded",
        62.0,
        88.0,
        -15,
        ["AST-OHT-KLR-02", "AST-FDR-BPL-07"],
    ),
    (
        "AST-OHT-BRG-01",
        "OHT-BRG-01",
        "Bairagarh Booster Relay Tank #1",
        "overhead_tank",
        "BPL",
        "BPL-BRG",
        "PHE",
        23.2710,
        77.3402,
        "degraded",
        64.0,
        61.0,
        -22,
        ["AST-PMP-KLR-04"],
    ),
    (
        "AST-PMP-ARE-01",
        "PMP-ARE-01",
        "Arera Colony Booster Pump #1 (Control)",
        "booster_pump",
        "BPL",
        "BPL-ARE",
        "PHE",
        23.2150,
        77.4340,
        "operational",
        91.0,
        72.0,
        -6,
        [],
    ),
    # Indore, Gwalior, Jabalpur assets
    (
        "AST-TRF-IND-11",
        "TRF-IND-11",
        "Rau 11kV Distribution Transformer #11",
        "feeder_33kv",
        "IND",
        "IND-RAU",
        "ENERGY",
        22.6355,
        75.8140,
        "degraded",
        52.0,
        96.0,
        -55,
        [],
    ),
    (
        "AST-PDS-GWL-05",
        "PDS-GWL-05",
        "Morar Civil Supplies Depot & PoS Hub",
        "ration_depot",
        "GWL",
        "GWL-MOR",
        "FOOD",
        26.2255,
        78.2220,
        "degraded",
        58.0,
        89.0,
        -40,
        [],
    ),
    (
        "AST-PHC-JBP-03",
        "PHC-JBP-03",
        "Ranjhi Community Health Centre",
        "phc_clinic",
        "JBP",
        "JBP-RNJ",
        "HEALTH",
        23.2045,
        79.9930,
        "degraded",
        55.0,
        94.0,
        -28,
        [],
    ),
]

WATER_TEXTS_KLR = [
    ("hi", "कोलार रोड वार्ड 81 में पिछले 4 दिन से नल में पानी नहीं आ रहा है, टंकी पूरी खाली है। संपर्क 9826012345"),
    ("hi", "सुबह की सप्लाई अनियमित है, बोरवेल और बूस्टर पंप खराब होने से लो प्रेशर पानी आ रहा है। श्री रमेश शर्मा"),
    ("en", "Irregular water supply in Kolar Road Sector B for 5 days; overhead tank pressure is extremely low. Call +91 9425011223"),
    ("mixed", "Kolar Road Ward 82 mein pani timing bilkul irregular hai, booster pump #4 band pada hai."),
    ("en", "No municipal drinking water in Ward 80 since booster pump tripped during evening voltage fluctuation."),
    ("hi", "कोलार क्षेत्र में पानी की सप्लाई केवल 15 मिनट आ रही है, कृपया पंप मोटर की मरम्मत कराएं।"),
    ("en", "Repeat complaint: drinking water pipeline dry after power outage at Kolar substation. Complainant: Anil Verma"),
    ("mixed", "Pani supply irregular hai Sector B Kolar mein, tanker bhejne ki zarurat hai."),
]

WATER_TEXTS_CONTROL = [
    ("en", "Minor water pipeline leakage near park gate in Arera Colony; pressure remains normal."),
    ("hi", "अरेरा कॉलोनी में पानी का बिल सुधार करवाना है, सप्लाई नियमित है।"),
]

POWER_TEXTS_RAU = [
    ("hi", "राऊ ब्लॉक में शाम 7 से 10 बजे रोज बिजली कटौती और वोल्टेज फ्लक्चुएशन हो रहा है।"),
    ("en", "Frequent transformer tripping in Rau Ward 75 every evening causing 3-hour power outage."),
    ("mixed", "Rau mein bijli bar-bar ja rahi hai, transformer overload lag raha hai."),
]

FOOD_TEXTS_MOR = [
    ("hi", "मोरार राशन दुकान पर गेहूं और चावल का स्टॉक खत्म बताया जा रहा है, बायोमेट्रिक मशीन भी बंद है।"),
    ("en", "PDS ration distribution delayed in Morar Ward 23 due to stockout and PoS authentication failure."),
]

HEALTH_TEXTS_RNJ = [
    ("hi", "रांझी स्वास्थ्य केंद्र में नर्स और डॉक्टर की कमी से मरीजों को 3 घंटे इंतजार करना पड़ रहा है।"),
    ("en", "Ranjhi PHC facing acute nursing staff shortage and essential medicine stockout."),
]


def seed_database(db_path: Optional[str] = None, force: bool = False) -> Dict[str, int]:
    """Seed deterministic synthetic Madhya Pradesh data with 4 planted ground-truth patterns."""
    init_db(db_path)
    rng = random.Random(20261201)

    with db_session(db_path) as conn:
        existing = conn.execute("SELECT COUNT(*) AS cnt FROM grievances").fetchone()["cnt"]
        if existing > 0 and not force:
            return {"status": "already_seeded", "grievances": existing}

        if force:
            for tbl in [
                "audit_logs",
                "intervention_ledger",
                "intervention_scenarios",
                "root_cause_hypotheses",
                "operational_signals",
                "grievances",
                "infrastructure_assets",
                "locations",
                "departments",
                "users",
            ]:
                conn.execute(f"DELETE FROM {tbl}")

        # 1. Users
        now_iso = ANCHOR_DATE.isoformat()
        for username, full_name, role, dept, dist, pwd in DEMO_USERS:
            conn.execute(
                """
                INSERT OR REPLACE INTO users
                    (username, full_name, role, department_code, district_code, password_hash, is_active, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 1, ?)
                """,
                (username, full_name, role, dept, dist, hash_password(pwd, salt="0123456789abcdef0123456789abcdef"), now_iso),
            )

        # 2. Departments
        for code, name, domain, sla, rule_ref in DEPARTMENTS:
            conn.execute(
                "INSERT OR REPLACE INTO departments VALUES (?, ?, ?, ?, ?)",
                (code, name, domain, sla, rule_ref),
            )

        # 3. Locations
        for row in LOCATIONS:
            conn.execute(
                """
                INSERT OR REPLACE INTO locations
                    (district_code, district_name, block_code, block_name, ward_cluster,
                     population_est, centroid_lat, centroid_lon, is_control_area)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                row,
            )

        # 4. Infrastructure Assets (Digital Twin)
        for (
            aid,
            acode,
            name,
            atype,
            dcode,
            bcode,
            dept,
            lat,
            lon,
            status,
            health,
            cap,
            maint_days_ago,
            deps,
        ) in INFRASTRUCTURE_ASSETS:
            maint_ts = (ANCHOR_DATE + timedelta(days=maint_days_ago)).isoformat()
            conn.execute(
                """
                INSERT OR REPLACE INTO infrastructure_assets
                    (id, asset_code, name, asset_type, district_code, block_code, department_code,
                     lat, lon, status, health_score, capacity_utilization, last_maintenance_at,
                     depends_on_asset_ids, data_provenance)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SYNTHETIC_DEMO')
                """,
                (aid, acode, name, atype, dcode, bcode, dept, lat, lon, status, health, cap, maint_ts, json.dumps(deps)),
            )

        # 5. Time-series Operational Signals & Grievances over 45 days (Day -44 to Day 0)
        grv_counter = 1
        sig_counter = 1
        total_pii_redacted = 0

        for day_offset in range(-44, 1):
            day_dt = ANCHOR_DATE + timedelta(days=day_offset)

            # --- PATTERN 1 (FLAGSHIP): Bhopal Kolar Road Irregular Water Supply ---
            # Pre-crisis baseline (day -44 to -25): 1-2 complaints/day, low signals
            # Crisis onset (day -24 to 0): Feeder voltage drops + Pump #4 thermal cutouts + overdue maintenance
            in_water_crisis = day_offset >= -24
            if in_water_crisis:
                # Planted Feeder 33kV voltage drop / outage signal
                if day_offset % 2 == 0 or day_offset >= -10:
                    dur = round(rng.uniform(3.5, 6.5), 1)
                    sev = round(min(0.95, 0.55 + (day_offset + 24) * 0.015), 2)
                    conn.execute(
                        """
                        INSERT INTO operational_signals VALUES
                        (?, ?, 'BPL', 'BPL-KLR', 'ENERGY', 'AST-FDR-BPL-07', 'power_outage', ?, ?, ?, 'kV_drop', ?, 'SYNTHETIC_DEMO')
                        """,
                        (
                            f"SIG-{sig_counter:04d}",
                            (day_dt - timedelta(hours=5)).isoformat(),
                            sev,
                            dur,
                            round(rng.uniform(26.5, 29.2), 1),
                            f"33kV Kolar Feeder #7 voltage sag & unscheduled trip ({dur}h) affecting pump intake.",
                        ),
                    )
                    sig_counter += 1

                # Planted Booster Pump #4 downtime signal
                pump_dur = round(rng.uniform(4.0, 9.5), 1)
                pump_sev = round(min(0.98, 0.62 + (day_offset + 24) * 0.014), 2)
                conn.execute(
                    """
                    INSERT INTO operational_signals VALUES
                    (?, ?, 'BPL', 'BPL-KLR', 'PHE', 'AST-PMP-KLR-04', 'pump_downtime', ?, ?, ?, 'hours_offline', ?, 'SYNTHETIC_DEMO')
                    """,
                    (
                        f"SIG-{sig_counter:04d}",
                        (day_dt - timedelta(hours=3)).isoformat(),
                        pump_sev,
                        pump_dur,
                        pump_dur,
                        f"Booster Pump PMP-KLR-04 thermal bearing trip; offline {pump_dur}h (maintenance 48d overdue).",
                    ),
                )
                sig_counter += 1

                # Overhead tank pressure drop
                pressure_pct = round(max(24.0, 58.0 - (day_offset + 24) * 1.2 + rng.uniform(-3, 3)), 1)
                conn.execute(
                    """
                    INSERT INTO operational_signals VALUES
                    (?, ?, 'BPL', 'BPL-KLR', 'PHE', 'AST-OHT-KLR-02', 'supply_pressure_drop', ?, ?, ?, 'percent_capacity', ?, 'SYNTHETIC_DEMO')
                    """,
                    (
                        f"SIG-{sig_counter:04d}",
                        (day_dt - timedelta(hours=1)).isoformat(),
                        round(1.0 - pressure_pct / 100.0, 2),
                        2.5,
                        pressure_pct,
                        f"Overhead Tank OHT-KLR-02 fill level dropped to {pressure_pct}% before morning supply window.",
                    ),
                )
                sig_counter += 1

                # Distractor signal: brief 1-day valve operator leave on day -18 (contradicted later)
                if day_offset == -18:
                    conn.execute(
                        """
                        INSERT INTO operational_signals VALUES
                        (?, ?, 'BPL', 'BPL-KLR', 'PHE', 'AST-DIST-KLR-W81', 'staff_shortage', 0.45, 8.0, 1.0, 'vacant_shifts',
                         'Single valve operator on 1-day medical leave; full staffing restored next morning.', 'SYNTHETIC_DEMO')
                        """,
                        (f"SIG-{sig_counter:04d}", day_dt.isoformat()),
                    )
                    sig_counter += 1

                # Secondary cascade to Bairagarh relay tank
                if day_offset % 3 == 0:
                    conn.execute(
                        """
                        INSERT INTO operational_signals VALUES
                        (?, ?, 'BPL', 'BPL-BRG', 'PHE', 'AST-OHT-BRG-01', 'supply_pressure_drop', 0.58, 3.0, 56.0, 'percent_capacity',
                         'Downstream relay pressure dip traced to Kolar Booster Pump #4 feed drop.', 'SYNTHETIC_DEMO')
                        """,
                        (f"SIG-{sig_counter:04d}", day_dt.isoformat()),
                    )
                    sig_counter += 1

            # Kolar Road Water Grievances (surge from ~2/day to ~7-10/day during crisis)
            n_klr = rng.randint(6, 10) if in_water_crisis else rng.randint(1, 3)
            if day_offset >= -7:
                n_klr += rng.randint(1, 3)
            for _ in range(n_klr):
                lang, raw = rng.choice(WATER_TEXTS_KLR)
                redacted, pii_n = redact_pii(raw)
                total_pii_redacted += pii_n
                is_rep = 1 if (in_water_crisis and rng.random() < 0.42) else 0
                is_reop = 1 if (in_water_crisis and rng.random() < 0.24) else 0
                sla_v = 1 if (in_water_crisis and rng.random() < 0.48) else 0
                st = "escalated" if sla_v else ("reopened" if is_reop else "open")
                conn.execute(
                    """
                    INSERT INTO grievances VALUES
                    (?, ?, ?, 'BPL', 'BPL-KLR', 'PHE', 'irregular_water_supply', ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 'SYNTHETIC_DEMO')
                    """,
                    (
                        f"GRV-{grv_counter:05d}",
                        f"DEMO-BPL-{grv_counter:05d}",
                        (day_dt + timedelta(minutes=rng.randint(0, 600))).isoformat(),
                        lang,
                        redacted,
                        pii_n,
                        st,
                        is_rep,
                        is_reop,
                        sla_v,
                    ),
                )
                grv_counter += 1

            # Bairagarh secondary water complaints
            n_brg = rng.randint(2, 4) if in_water_crisis else rng.randint(0, 1)
            for _ in range(n_brg):
                lang, raw = ("hi", "बैरागढ़ में सुबह पानी का प्रेशर बहुत कम आ रहा है, टंकी पूरी नहीं भर रही।") if rng.random() < 0.5 else ("en", "Low morning water pressure in Bairagarh relay zone following Kolar pump disruption.")
                conn.execute(
                    """
                    INSERT INTO grievances VALUES
                    (?, ?, ?, 'BPL', 'BPL-BRG', 'PHE', 'irregular_water_supply', ?, ?, 0, 'open', ?, 0, ?, NULL, NULL, 'SYNTHETIC_DEMO')
                    """,
                    (
                        f"GRV-{grv_counter:05d}",
                        f"DEMO-BPL-{grv_counter:05d}",
                        (day_dt + timedelta(minutes=rng.randint(0, 600))).isoformat(),
                        lang,
                        raw,
                        1 if rng.random() < 0.25 else 0,
                        1 if rng.random() < 0.2 else 0,
                    ),
                )
                grv_counter += 1

            # Arera Colony Control Block (stable 1-2/day across full 45 days)
            for _ in range(rng.randint(1, 2)):
                lang, raw = rng.choice(WATER_TEXTS_CONTROL)
                conn.execute(
                    """
                    INSERT INTO grievances VALUES
                    (?, ?, ?, 'BPL', 'BPL-ARE', 'PHE', 'irregular_water_supply', ?, ?, 0, 'resolved', 0, 0, 0, NULL, NULL, 'SYNTHETIC_DEMO')
                    """,
                    (
                        f"GRV-{grv_counter:05d}",
                        f"DEMO-BPL-{grv_counter:05d}",
                        (day_dt + timedelta(minutes=rng.randint(0, 600))).isoformat(),
                        lang,
                        raw,
                    ),
                )
                grv_counter += 1

            # --- PATTERN 2: Indore Rau Evening Transformer Overload ---
            in_power_surge = day_offset >= -18
            if in_power_surge and day_offset % 2 == 0:
                conn.execute(
                    """
                    INSERT INTO operational_signals VALUES
                    (?, ?, 'IND', 'IND-RAU', 'ENERGY', 'AST-TRF-IND-11', 'power_outage', 0.78, 3.2, 96.0, 'load_pct',
                     'Rau 11kV Transformer #11 exceeded 95% peak evening load and tripped.', 'SYNTHETIC_DEMO')
                    """,
                    (f"SIG-{sig_counter:04d}", day_dt.isoformat()),
                )
                sig_counter += 1
            for _ in range(rng.randint(4, 7) if in_power_surge else rng.randint(1, 2)):
                lang, raw = rng.choice(POWER_TEXTS_RAU)
                conn.execute(
                    """
                    INSERT INTO grievances VALUES
                    (?, ?, ?, 'IND', 'IND-RAU', 'ENERGY', 'power_outage', ?, ?, 0, 'open', ?, 0, ?, NULL, NULL, 'SYNTHETIC_DEMO')
                    """,
                    (
                        f"GRV-{grv_counter:05d}",
                        f"DEMO-IND-{grv_counter:05d}",
                        day_dt.isoformat(),
                        lang,
                        raw,
                        1 if in_power_surge and rng.random() < 0.3 else 0,
                        1 if in_power_surge and rng.random() < 0.35 else 0,
                    ),
                )
                grv_counter += 1

            # --- PATTERN 3: Gwalior Morar PDS Ration Stockout ---
            in_food_surge = day_offset >= -14
            if in_food_surge and day_offset % 3 == 0:
                conn.execute(
                    """
                    INSERT INTO operational_signals VALUES
                    (?, ?, 'GWL', 'GWL-MOR', 'FOOD', 'AST-PDS-GWL-05', 'sla_breach_batch', 0.71, 6.0, 22.0, 'stock_pct',
                     'Morar PDS Depot grain stock below 25% threshold with PoS biometric gateway timeouts.', 'SYNTHETIC_DEMO')
                    """,
                    (f"SIG-{sig_counter:04d}", day_dt.isoformat()),
                )
                sig_counter += 1
            for _ in range(rng.randint(3, 5) if in_food_surge else rng.randint(0, 1)):
                lang, raw = rng.choice(FOOD_TEXTS_MOR)
                conn.execute(
                    """
                    INSERT INTO grievances VALUES
                    (?, ?, ?, 'GWL', 'GWL-MOR', 'FOOD', 'ration_distribution_delay', ?, ?, 0, 'open', 0, 0, ?, NULL, NULL, 'SYNTHETIC_DEMO')
                    """,
                    (
                        f"GRV-{grv_counter:05d}",
                        f"DEMO-GWL-{grv_counter:05d}",
                        day_dt.isoformat(),
                        lang,
                        raw,
                        1 if in_food_surge and rng.random() < 0.4 else 0,
                    ),
                )
                grv_counter += 1

            # --- PATTERN 4: Jabalpur Ranjhi PHC Staff Shortage ---
            in_health_surge = day_offset >= -16
            if in_health_surge and day_offset % 3 == 0:
                conn.execute(
                    """
                    INSERT INTO operational_signals VALUES
                    (?, ?, 'JBP', 'JBP-RNJ', 'HEALTH', 'AST-PHC-JBP-03', 'staff_shortage', 0.74, 8.0, 42.0, 'vacancy_pct',
                     'Ranjhi PHC nursing shift fill rate dropped to 58% across evening OPD.', 'SYNTHETIC_DEMO')
                    """,
                    (f"SIG-{sig_counter:04d}", day_dt.isoformat()),
                )
                sig_counter += 1
            for _ in range(rng.randint(2, 4) if in_health_surge else rng.randint(0, 1)):
                lang, raw = rng.choice(HEALTH_TEXTS_RNJ)
                conn.execute(
                    """
                    INSERT INTO grievances VALUES
                    (?, ?, ?, 'JBP', 'JBP-RNJ', 'HEALTH', 'phc_staff_shortage', ?, ?, 0, 'open', 0, 0, ?, NULL, NULL, 'SYNTHETIC_DEMO')
                    """,
                    (
                        f"GRV-{grv_counter:05d}",
                        f"DEMO-JBP-{grv_counter:05d}",
                        day_dt.isoformat(),
                        lang,
                        raw,
                        1 if in_health_surge and rng.random() < 0.35 else 0,
                    ),
                )
                grv_counter += 1

        # 6. Seed Competing Root-Cause Hypotheses for Bhopal Kolar Road Water Supply (Flagship)
        hypotheses = [
            (
                "HYP-BPL-KLR-01",
                "BPL-KLR:PHE:irregular_water_supply",
                "BPL",
                "BPL-KLR",
                "PHE",
                "Compound Failure: Overdue Booster Pump #4 Bearing Wear + 33kV Feeder #7 Voltage Sags",
                "Recurring 33kV feeder voltage drops (26.5-29.2 kV) trigger thermal trips on Booster Pump PMP-KLR-04, whose bearing maintenance is 48 days overdue. This prevents Overhead Tank OHT-KLR-02 from exceeding 35% fill before morning supply, driving the 3.4x Hindi/English grievance surge across Wards 80-83 and cascading to Bairagarh.",
                "STRONG_OPERATIONAL_LINK",
                0.87,
                [
                    "25 consecutive days of PMP-KLR-04 thermal downtime logs (4.0-9.5h/day) preceding daily complaint peaks by 3-6 hours.",
                    "16 voltage sag events on 33kV Feeder FDR-BPL-07 temporally aligned (lag-0/lag-1 r > 0.78) with pump cutouts.",
                    "OHT-KLR-02 fill telemetry fell below 35% on 19 of the last 24 days.",
                    "Matched control block Arera Colony (BPL-ARE) with healthy pump PMP-ARE-01 showed no complaint surge during identical weather.",
                ],
                [
                    "Minor non-supply billing/leakage complaints (~12% of cluster) occur even on days with <4h pump downtime.",
                ],
                [
                    "Direct pump vibration sensor log (not digitized; requires manual field multimeter & bearing clearance check).",
                    "Substation harmonic distortion log from MPMKVVCL SCADA.",
                ],
                [
                    "Dispatch PHE mechanical engineer to inspect PMP-KLR-04 bearing housing and starter relay within 24 hours.",
                    "Jointly verify 33kV Feeder #7 tap-changer voltage regulation with MPMKVVCL Bhopal division.",
                    "Record OHT-KLR-02 morning head pressure before and after temporary backup deployment.",
                ],
                "pending",
                None,
                None,
                now_iso,
            ),
            (
                "HYP-BPL-KLR-02",
                "BPL-KLR:PHE:irregular_water_supply",
                "BPL",
                "BPL-KLR",
                "PHE",
                "Competing Hypothesis: Valve Operator Staffing Gap in Wards 80-83",
                "Hypothesis that irregular supply schedules are primarily caused by field valve-operator absenteeism rather than mechanical or electrical infrastructure failure.",
                "CONTRADICTED",
                0.21,
                [
                    "One recorded 1-day valve operator medical leave on Day -18.",
                ],
                [
                    "Full valve-operator attendance was restored on Day -17, yet grievance volume continued rising by +45% over Days -16 to 0.",
                    "Does not explain low fill levels inside Overhead Tank OHT-KLR-02 prior to valve opening.",
                ],
                [
                    "Biometric shift-handover logs for contracted field helpers.",
                ],
                [
                    "Audit last 14 days of shift attendance register solely to rule out informal scheduling delays.",
                ],
                "pending",
                None,
                None,
                now_iso,
            ),
            (
                "HYP-BPL-KLR-03",
                "BPL-KLR:PHE:irregular_water_supply",
                "BPL",
                "BPL-KLR",
                "PHE",
                "Competing Hypothesis: Seasonal Demand Spike & Unmetered Commercial Draw",
                "Hypothesis that rising seasonal consumption alone exceeds distribution capacity without an upstream asset fault.",
                "CORRELATION_ONLY",
                0.38,
                [
                    "Complaints concentrate during peak morning 6-9 AM household demand windows.",
                ],
                [
                    "Control area Arera Colony (similar demographic density and temperature) remained stable at 1-2 complaints/day.",
                    "Cannot explain sudden step-change onset on Day -24 aligned with pump downtime.",
                ],
                [
                    "Bulk flow-meter readings at Kolar Ward 81 commercial corridor.",
                ],
                [
                    "Run temporary ultrasonic clamp-on flow meter check after pump restoration to separate demand growth from supply loss.",
                ],
                "pending",
                None,
                None,
                now_iso,
            ),
            (
                "HYP-IND-RAU-01",
                "IND-RAU:ENERGY:power_outage",
                "IND",
                "IND-RAU",
                "ENERGY",
                "Evening Peak Load Saturation on Rau 11kV Transformer #11",
                "Transformer TRF-IND-11 operates above 95% rated capacity during 7-10 PM peak load, tripping thermal relays and generating recurring outage complaints.",
                "STRONG_OPERATIONAL_LINK",
                0.84,
                [
                    "10 transformer overload trips (>95% load) over 18 days aligned with evening complaint spikes.",
                    "Control block Vijay Nagar (IND-VJN) showed zero overload trips.",
                ],
                [
                    "Two daytime feeder outages were due to scheduled tree-trimming rather than load saturation.",
                ],
                [
                    "Phase-wise amp load imbalance log for feeder spur #3.",
                ],
                [
                    "Rebalance 3-phase residential load and schedule 200 kVA augmentation transformer.",
                ],
                "accepted",
                "Verified by Indore DISCOM executive engineer; load-balancing initiated.",
                "collector_bpl",
                now_iso,
            ),
        ]

        for h in hypotheses:
            conn.execute(
                """
                INSERT OR REPLACE INTO root_cause_hypotheses VALUES
                (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    h[0],
                    h[1],
                    h[2],
                    h[3],
                    h[4],
                    h[5],
                    h[6],
                    h[7],
                    h[8],
                    json.dumps(h[9]),
                    json.dumps(h[10]),
                    json.dumps(h[11]),
                    json.dumps(h[12]),
                    h[13],
                    h[14],
                    h[15],
                    h[16],
                ),
            )

        # 7. Seed one historical verified intervention in Indore for immediate Ledger richness
        conn.execute(
            """
            INSERT OR REPLACE INTO intervention_ledger VALUES
            (?, NULL, ?, 'ENERGY', 'IND', 'IND-RAU', 'IND-VJN', 'power_outage',
             'Executive Engineer (MPPKVVCL Indore)', 'Load-balancing crew + 1 spare 200kVA transformer unit',
             420000.0, '2026-11-10', '2026-11-24', 'verified', 'collector_bpl', ?,
             ?, ?, ?, ?, 'MEASURABLE_IMPROVEMENT',
             'Evening transformer trips dropped by 72% after phase load rebalancing; control area remained flat.', ?)
            """,
            (
                "INT-IND-001",
                "Rau Transformer #11 Phase Load Rebalancing & Thermal Relay Upgrade",
                (ANCHOR_DATE - timedelta(days=20)).isoformat(),
                json.dumps({"avg_daily_grievances": 5.6, "repeat_rate_pct": 31.0, "sla_breach_pct": 38.0, "avg_outage_hours": 3.4}),
                json.dumps({"avg_daily_grievances": 1.9, "repeat_rate_pct": 11.0, "sla_breach_pct": 12.0, "avg_outage_hours": 0.9}),
                json.dumps({"avg_daily_grievances": 1.4, "repeat_rate_pct": 8.0, "sla_breach_pct": 9.0, "avg_outage_hours": 0.5}),
                json.dumps({"avg_daily_grievances": 1.5, "repeat_rate_pct": 8.5, "sla_breach_pct": 9.5, "avg_outage_hours": 0.6}),
                now_iso,
            ),
        )

        # 8. Seed Cross-Department Domino Dependencies (Feature 1)
        domino_rows = [
            (
                "DOM-BPL-01", "BPL", "BPL-KLR", "ENERGY", "PHE",
                "33kV Feeder Power Supply", "Booster Pump Water Distribution",
                "Voltage drops on 33kV Kolar Feeder #7 trigger thermal cutouts on Booster Pump #4, starving Overhead Tank OHT-KLR-02.",
                0.89, ["AST-FDR-BPL-07", "AST-PMP-KLR-04", "AST-OHT-KLR-02"],
                "Isolated mechanical pump wear without grid voltage instability.", "pending_review", None, now_iso,
            ),
            (
                "DOM-BPL-02", "BPL", "BPL-KLR", "PHE", "HEALTH",
                "Municipal Water Supply", "Kolar Primary Health Centre Operations",
                "Sustained water pressure collapse below 35% reduces sanitation & sterilization capacity at Kolar PHC.",
                0.78, ["AST-OHT-KLR-02", "AST-PHC-KLR-01"],
                "Independent PHC staffing or supply-chain delay.", "pending_review", None, now_iso,
            ),
            (
                "DOM-IND-01", "IND", "IND-RAU", "ENERGY", "FOOD",
                "Feeder Power Continuity", "PDS PoS Biometric & Cold Storage",
                "Evening feeder overload interrupts PoS biometric authentication at Rau ration depots.",
                0.71, ["IND-RAU"],
                "Cellular backhaul congestion during evening peak.", "validated", "Confirmed during Rau feeder audit.", now_iso,
            ),
        ]
        for d in domino_rows:
            conn.execute(
                """
                INSERT OR REPLACE INTO cross_dept_dependencies VALUES
                (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (d[0], d[1], d[2], d[3], d[4], d[5], d[6], d[7], d[8], json.dumps(d[9]), d[10], d[11], d[12], d[13]),
            )

        # 9. Seed Failure DNA Signatures (Feature 6)
        signatures = [
            (
                "DNA-WATER-PUMP-01", "Voltage-Triggered Booster Pump Cascade", "Water Supply & Pipelines",
                {"outage_hours_norm": 0.85, "repeat_rate_norm": 0.78, "sla_breach_norm": 0.82, "maintenance_overdue_norm": 0.90, "power_coupling_norm": 0.88},
                ["Repeated pump thermal cutouts", "45+ day overdue bearing maintenance", "33kV feeder voltage sag", "Bilingual low-pressure complaint spike"],
                "Feeder voltage sag + deferred pump bearing overhaul causing tank depletion.",
                "Combined Package: Pump bearing overhaul + 250kVA DG backup + feeder relay tuning.",
                1, ["BPL-KLR (Active)", "Sehore Ashta 2025 Demo"], "verified", now_iso,
            ),
            (
                "DNA-POWER-TX-02", "Evening Peak Transformer Overload", "Electricity Distribution",
                {"outage_hours_norm": 0.72, "repeat_rate_norm": 0.60, "sla_breach_norm": 0.65, "maintenance_overdue_norm": 0.55, "power_coupling_norm": 0.92},
                ["Evening 19:00-22:00 voltage trippings", "Single-phase overload", "Billing & outage complaint co-occurrence"],
                "Unbalanced phase load on distribution transformer during evening peak.",
                "Phase load rebalancing + thermal relay upgrade.",
                1, ["IND-RAU (Verified -72% trips)"], "verified", now_iso,
            ),
            (
                "DNA-PDS-AUTH-03", "PDS Stockout & Biometric Auth Lag", "PDS Ration Distribution",
                {"outage_hours_norm": 0.40, "repeat_rate_norm": 0.50, "sla_breach_norm": 0.70, "maintenance_overdue_norm": 0.30, "power_coupling_norm": 0.45},
                ["Month-start ration queue spikes", "e-PoS timeout errors", "Delayed grain dispatch"],
                "Supply dispatch lag combined with e-PoS server timeout.",
                "Pre-month buffer stock + offline OTP fallback authorization.",
                1, ["GWL-MOR"], "verified", now_iso,
            ),
        ]
        for s in signatures:
            conn.execute(
                """
                INSERT OR REPLACE INTO failure_signatures VALUES
                (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (s[0], s[1], s[2], json.dumps(s[3]), json.dumps(s[4]), s[5], s[6], s[7], json.dumps(s[8]), s[9], s[10]),
            )

        # 10. Seed Official Service Standards (Feature 11)
        standards = [
            ("STD-PHE-01", "PHE", "irregular_water_supply", 7, "Inspect booster pump within 24h; deploy emergency tankers if outage > 48h; restore within 7 days.", "MP Lok Seva Guarantee Act — Urban Water Supply Charter (Demo Ref)", "2024-06-01", 0),
            ("STD-ENERGY-01", "ENERGY", "power_outage", 3, "Feeder fault isolation within 4h; transformer replacement/load-balancing within 72h.", "MP Electricity Supply Code 2021 (Demo Ref)", "2021-09-15", 0),
            ("STD-HEALTH-01", "HEALTH", "clinic_staffing_and_medicine", 5, "Ensure minimum 2 paramedics per PHC and essential drug stock replenishment within 5 days.", "MP Public Health Citizen Charter (Demo Ref)", "2020-03-10", 1),
            ("STD-FOOD-01", "FOOD", "pds_ration_delay", 7, "Resolve biometric/e-PoS denial via Aadhaar OTP or register fallback within 48h; stockout within 7 days.", "NFSA / MP PDS Control Order (Demo Ref)", "2023-11-01", 0),
        ]
        for st in standards:
            conn.execute("INSERT OR REPLACE INTO service_standards VALUES (?, ?, ?, ?, ?, ?, ?, ?)", st)

        # 11. Seed Early Warning Alerts (Feature 13)
        alerts = [
            (
                "ALT-BPL-KLR-01", "BPL", "BPL-KLR", "PHE", "CRITICAL", "CASCADE_RISK",
                "Kolar Booster Pump #4 Cascade & Complaint Debt Surge",
                "Pump health dropped to 28/100 with 48-day overdue maintenance and 33kV feeder voltage drops.",
                ["AST-PMP-KLR-04", "AST-FDR-BPL-07", "HYP-BPL-KLR-01"],
                ["Inspect pump bearings and 33kV relay", "Stage 250kVA DG backup", "Review What-If Combined Package"],
                "open", "phe_officer", None, now_iso, now_iso,
            ),
            (
                "ALT-SILENT-BRG-01", "BPL", "BPL-BRG", "PHE", "HIGH", "SILENT_FAILURE",
                "Potential Silent Degradation in Bairagarh Relay Zone",
                "Asset health degraded (58/100) and operational alerts rising while formal grievances remain moderate — verify access barriers.",
                ["BPL-BRG"],
                ["Conduct field pressure check in Wards 02-05", "Verify CM Helpline 181 reporting access"],
                "open", "field_eng_klr", None, now_iso, now_iso,
            ),
        ]
        for al in alerts:
            conn.execute(
                "INSERT OR REPLACE INTO early_warning_alerts VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (al[0], al[1], al[2], al[3], al[4], al[5], al[6], al[7], json.dumps(al[8]), json.dumps(al[9]), al[10], al[11], al[12], al[13], al[14]),
            )

        # 12. Seed Jan-Signal Voice Reports (Feature 10)
        voice_samples = [
            ("VOC-BPL-01", "BPL", "BPL-KLR", "PHE", "hi", 1, 30, "कोलार सेक्टर बी में तीन दिन से नल में पानी बहुत कम आ रहा है, संपर्क [REDACTED_PHONE]", "कोलार सेक्टर बी में तीन दिन से नल में पानी बहुत कम आ रहा है, संपर्क [REDACTED_PHONE]", "Low water pressure & pump outage (Kolar Sector B)", 1, "SYNTHETIC_DEMO", now_iso),
            ("VOC-IND-01", "IND", "IND-RAU", "ENERGY", "en", 1, 30, "Evening voltage drops in Rau Ward 75 tripping household appliances", "Evening voltage drops in Rau Ward 75 tripping household appliances", "Evening feeder voltage instability (Rau)", 0, "SYNTHETIC_DEMO", now_iso),
        ]
        for vs in voice_samples:
            conn.execute("INSERT OR REPLACE INTO voice_signals VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", vs)

        # 13. Seed Civic Learning Memory (Feature 15)
        memories = [
            (
                "MEM-IND-2026-01", "Rau Transformer Phase Rebalancing Verified Outcome", "IND", "ENERGY",
                "Unbalanced evening peak load on 200kVA distribution transformer.",
                "Load-balancing crew + spare 200kVA unit + thermal relay upgrade.",
                "72% reduction in evening trips; daily grievances dropped from 5.6 to 1.9 vs. flat control area.",
                "Applicable where evening voltage dips precede outage complaints by 0-1 days.",
                0, "collector_bpl", now_iso,
            ),
            (
                "MEM-BPL-2025-02", "Kolar Booster Pump Bearing Overhaul Precedent", "BPL", "PHE",
                "Deferred bearing lubrication (>45 days) combined with feeder voltage sag.",
                "Mechanical overhaul + temporary mobile DG set during 48h repair window.",
                "Historical 64% drop in repeat water complaints within 14 days (Synthetic Precedent).",
                "Requires verifying 33kV feeder voltage stability alongside pump repair.",
                0, "phe_officer", now_iso,
            ),
        ]
        for mem in memories:
            conn.execute("INSERT OR REPLACE INTO civic_memory VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", mem)

        log_audit(
            conn,
            actor_username="system_seeder",
            actor_role="system",
            action="SEED_SYNTHETIC_DATA",
            resource_type="database",
            resource_id="civic_pulse_demo_v1",
            details={
                "grievances_seeded": grv_counter - 1,
                "operational_signals_seeded": sig_counter - 1,
                "pii_tokens_redacted": total_pii_redacted,
                "provenance": "SYNTHETIC_DEMO",
            },
        )

    return {
        "status": "seeded",
        "grievances": grv_counter - 1,
        "operational_signals": sig_counter - 1,
        "pii_tokens_redacted": total_pii_redacted,
    }


if __name__ == "__main__":
    result = seed_database(force=True)
    print("CIVIC PULSE synthetic seed complete:", result)
