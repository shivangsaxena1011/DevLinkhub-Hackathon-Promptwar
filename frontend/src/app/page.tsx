"use client";

import React, { useEffect, useState, useCallback } from "react";
import { apiFetch } from "@/lib/api";
import type { CommandOverview, RootCauseGraphResponse, UserSession } from "@/types";
import CommandDashboard from "@/components/CommandDashboard";
import RootCauseGraph from "@/components/RootCauseGraph";
import DigitalTwinMap from "@/components/DigitalTwinMap";
import ComplaintDebtForecast from "@/components/ComplaintDebtForecast";
import WhatIfLab from "@/components/WhatIfLab";
import AIInvestigator from "@/components/AIInvestigator";
import InterventionLedger from "@/components/InterventionLedger";
import DataAndAudit from "@/components/DataAndAudit";

type TabKey =
  | "command"
  | "root_cause"
  | "digital_twin"
  | "forecast"
  | "what_if"
  | "investigator"
  | "ledger"
  | "governance";

const NAV_ITEMS: { key: TabKey; label: string }[] = [
  { key: "command", label: "Command Centre" },
  { key: "root_cause", label: "Root-Cause Graph" },
  { key: "digital_twin", label: "Digital Twin" },
  { key: "forecast", label: "Complaint Debt" },
  { key: "what_if", label: "What-If Lab" },
  { key: "investigator", label: "AI Investigator" },
  { key: "ledger", label: "Impact Ledger" },
  { key: "governance", label: "CSV & Audit Log" },
];

const DISTRICT_BLOCKS: Record<string, { code: string; label: string }[]> = {
  ALL: [
    { code: "BPL-KLR", label: "Kolar Road (BPL-KLR)" },
    { code: "BPL-ARE", label: "Arera Colony Control (BPL-ARE)" },
    { code: "IND-RAU", label: "Rau (IND-RAU)" },
    { code: "GWL-MOR", label: "Morar (GWL-MOR)" },
    { code: "JBP-RNJ", label: "Ranjhi (JBP-RNJ)" },
  ],
  BPL: [
    { code: "BPL-KLR", label: "Kolar Road (BPL-KLR)" },
    { code: "BPL-ARE", label: "Arera Colony Control (BPL-ARE)" },
  ],
  IND: [{ code: "IND-RAU", label: "Rau (IND-RAU)" }],
  GWL: [{ code: "GWL-MOR", label: "Morar (GWL-MOR)" }],
  JBP: [{ code: "JBP-RNJ", label: "Ranjhi (JBP-RNJ)" }],
};

export default function CivicPulseApp() {
  const [tab, setTab] = useState<TabKey>("command");
  const [district, setDistrict] = useState("BPL");
  const [block, setBlock] = useState("BPL-KLR");
  const [department, setDepartment] = useState("PHE");
  const [days, setDays] = useState(30);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any>(null);

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserSession | null>(null);

  const [overview, setOverview] = useState<CommandOverview | null>(null);
  const [rootCause, setRootCause] = useState<RootCauseGraphResponse | null>(null);
  const [twinData, setTwinData] = useState<any>(null);
  const [forecastData, setForecastData] = useState<any>(null);
  const [whatIfComp, setWhatIfComp] = useState<any>(null);
  const [investigatorData, setInvestigatorData] = useState<any>(null);
  const [investigatorLoading, setInvestigatorLoading] = useState(false);
  const [ledgerItems, setLedgerItems] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);

  const loadAll = useCallback(async () => {
    const effectiveDistrict = district === "ALL" ? "BPL" : district;
    const effectiveDept = department === "ALL" ? "PHE" : department;
    const [ov, rc, tw, fc, wi, ld, au, nt] = await Promise.all([
      apiFetch<CommandOverview>(`/command/overview?district_code=${district}&department_code=${department}&days=${days}`, {}, token),
      apiFetch<RootCauseGraphResponse>(`/root-cause/graph?district_code=${effectiveDistrict}&block_code=${block}&department_code=${effectiveDept}`, {}, token),
      apiFetch<any>(`/digital-twin/district/${effectiveDistrict}`, {}, token),
      apiFetch<any>(`/forecast/complaint-debt?district_code=${effectiveDistrict}&block_code=${block}&department_code=${effectiveDept}`, {}, token),
      apiFetch<any>(`/what-if/compare?district_code=${effectiveDistrict}&block_code=${block}&department_code=${effectiveDept}`, {}, token),
      apiFetch<any[]>(`/ledger/interventions`, {}, token),
      apiFetch<any[]>(`/audit/logs?limit=40`, {}, token),
      apiFetch<any[]>(`/command/notifications`, {}, token),
    ]);
    setOverview(ov);
    setRootCause(rc);
    setTwinData(tw);
    setForecastData(fc);
    setWhatIfComp(wi);
    setLedgerItems(ld);
    setAuditLogs(au);
    setNotifications(nt);
  }, [district, block, department, days, token]);

  useEffect(() => {
    loadAll().catch(console.error);
  }, [loadAll]);

  async function signInAs(username: string) {
    const res = await apiFetch<{ access_token: string; user: UserSession }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password: "demo123" }),
    });
    setToken(res.access_token);
    setUser(res.user);
  }

  async function runInvestigator() {
    setInvestigatorLoading(true);
    try {
      const res = await apiFetch(
        "/investigator/run",
        {
          method: "POST",
          body: JSON.stringify({
            district_code: district === "ALL" ? "BPL" : district,
            block_code: block,
            department_code: department === "ALL" ? "PHE" : department,
          }),
        },
        token
      );
      setInvestigatorData(res);
    } finally {
      setInvestigatorLoading(false);
    }
  }

  async function handleSearch(q: string) {
    setSearchQuery(q);
    if (q.trim().length >= 2) {
      const res = await apiFetch(`/command/search?q=${encodeURIComponent(q)}`, {}, token);
      setSearchResults(res);
    } else {
      setSearchResults(null);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-navy-950 text-slate-100 md:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-tealpulse-500 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-navy-950"
      >
        Skip to main content
      </a>

      <aside aria-label="Sidebar" className="hidden w-64 flex-col border-r border-slate-800/80 bg-navy-900 p-4 md:flex">
        <div className="mb-6">
          <div className="text-lg font-bold tracking-wide text-tealpulse-400">CIVIC PULSE</div>
          <div className="text-[11px] text-slate-400">Madhya Pradesh Service Failure Intelligence</div>
        </div>
        <nav aria-label="Primary navigation" className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              aria-current={tab === item.key ? "page" : undefined}
              className={`w-full rounded-lg px-3 py-2 text-left text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400 ${
                tab === item.key
                  ? "bg-tealpulse-500/15 text-tealpulse-300 border border-tealpulse-500/30"
                  : "text-slate-300 hover:bg-navy-800"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="mt-4 rounded-lg border border-slate-800 bg-navy-950 p-3 text-[11px]">
          <div className="font-semibold text-slate-300">Demo Role Switcher</div>
          <div className="mt-1 text-slate-400" aria-live="polite">
            {user ? `${user.full_name} (${user.role})` : "Read-Only Viewer"}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" onClick={() => signInAs("collector_bpl")} className="rounded bg-tealpulse-600 px-2 py-1 text-[10px] text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400">Collector</button>
            <button type="button" onClick={() => signInAs("phe_officer")} className="rounded bg-navy-800 px-2 py-1 text-[10px] text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400">PHE Officer</button>
            <button type="button" onClick={() => signInAs("field_eng_klr")} className="rounded bg-navy-800 px-2 py-1 text-[10px] text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400">Engineer</button>
            <button type="button" onClick={() => signInAs("gov_auditor")} className="rounded bg-navy-800 px-2 py-1 text-[10px] text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400">Auditor</button>
          </div>
        </div>
      </aside>

      <div className="border-b border-slate-800/80 bg-navy-900 p-3 md:hidden">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-bold tracking-wide text-tealpulse-400">CIVIC PULSE</span>
          <span className="text-[11px] text-slate-400">{user ? user.role : "Viewer"}</span>
        </div>
        <nav aria-label="Mobile navigation" className="flex gap-1.5 overflow-x-auto pb-1">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              aria-current={tab === item.key ? "page" : undefined}
              className={`shrink-0 rounded-md px-2.5 py-1.5 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400 ${
                tab === item.key
                  ? "bg-tealpulse-500/20 text-tealpulse-300 border border-tealpulse-500/40"
                  : "bg-navy-950 text-slate-300"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>

      <main id="main-content" className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="mb-4 rounded-lg border border-tealpulse-500/30 bg-tealpulse-500/10 px-4 py-2 text-xs text-tealpulse-200">
          <strong>SYNTHETIC DEMONSTRATION:</strong> All Madhya Pradesh district data, asset states, forecasts, and What-If simulations are clearly labelled synthetic records — not connected to live government infrastructure.
        </div>

        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by district"
              value={district}
              onChange={(e) => {
                const nextDist = e.target.value;
                setDistrict(nextDist);
                const blocks = DISTRICT_BLOCKS[nextDist] || DISTRICT_BLOCKS.BPL;
                setBlock(blocks[0].code);
              }}
              className="rounded-lg border border-slate-700 bg-navy-900 px-3 py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400"
            >
              <option value="ALL">All MP Demo Districts</option>
              <option value="BPL">Bhopal (BPL)</option>
              <option value="IND">Indore (IND)</option>
              <option value="GWL">Gwalior (GWL)</option>
              <option value="JBP">Jabalpur (JBP)</option>
            </select>
            <select
              aria-label="Filter by block"
              value={block}
              onChange={(e) => setBlock(e.target.value)}
              className="rounded-lg border border-slate-700 bg-navy-900 px-3 py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400"
            >
              {(DISTRICT_BLOCKS[district] || DISTRICT_BLOCKS.BPL).map((b) => (
                <option key={b.code} value={b.code}>
                  {b.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="rounded-lg border border-slate-700 bg-navy-900 px-3 py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400"
            >
              <option value="ALL">All Departments</option>
              <option value="PHE">PHE (Water Supply)</option>
              <option value="ENERGY">MP Power (Energy)</option>
              <option value="HEALTH">Public Health</option>
              <option value="FOOD">Food & PDS</option>
            </select>
            <select
              aria-label="Filter by time range"
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-navy-900 px-3 py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400"
            >
              <option value={14}>Last 14 Days</option>
              <option value={30}>Last 30 Days</option>
              <option value={45}>Last 45 Days</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="search"
              aria-label="Global search across grievances, assets, and hypotheses"
              value={searchQuery}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="Global search (pump, Kolar, पानी)..."
              className="w-56 rounded-lg border border-slate-700 bg-navy-900 px-3 py-1.5 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400"
            />
            <span aria-live="polite" className="rounded-lg border border-slate-700 bg-navy-900 px-2.5 py-1.5 text-xs text-tealpulse-300">
              Alerts: {notifications.length}
            </span>
          </div>
        </header>

        {searchResults && (
          <div className="mb-6 panel-card p-4 text-xs">
            <div className="font-semibold text-tealpulse-400">
              Search Results for &ldquo;{searchResults.query}&rdquo;
            </div>
            <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>Hypotheses: {searchResults.hypotheses.length}</div>
              <div>Assets: {searchResults.assets.length}</div>
              <div>Grievances: {searchResults.grievances.length}</div>
            </div>
          </div>
        )}

        {tab === "command" && (
          <CommandDashboard
            overview={overview}
            onSelectHotspot={(d, b) => {
              setDistrict(d);
              setBlock(b);
              setTab("root_cause");
            }}
          />
        )}
        {tab === "root_cause" && <RootCauseGraph data={rootCause} token={token} onRefresh={loadAll} />}
        {tab === "digital_twin" && <DigitalTwinMap districtCode={district === "ALL" ? "BPL" : district} twinData={twinData} />}
        {tab === "forecast" && <ComplaintDebtForecast data={forecastData} />}
        {tab === "what_if" && (
          <WhatIfLab
            districtCode={district === "ALL" ? "BPL" : district}
            blockCode={block}
            departmentCode={department === "ALL" ? "PHE" : department}
            comparison={whatIfComp}
            token={token}
            onPromoted={() => {
              loadAll();
              setTab("ledger");
            }}
          />
        )}
        {tab === "investigator" && <AIInvestigator data={investigatorData} onRun={runInvestigator} loading={investigatorLoading} />}
        {tab === "ledger" && <InterventionLedger items={ledgerItems} token={token} onRefresh={loadAll} />}
        {tab === "governance" && <DataAndAudit auditLogs={auditLogs} token={token} onImported={loadAll} />}
      </main>
    </div>
  );
}
