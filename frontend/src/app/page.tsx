"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  LayoutDashboard,
  GitBranch,
  Network,
  TrendingUp,
  Sliders,
  Bot,
  ClipboardCheck,
  ShieldCheck,
  Bell,
  Search,
  Menu,
  X,
  UserCheck,
  RefreshCw,
  Clock,
  Briefcase,
  Radio,
  Compass,
  Sun,
  Moon,
  LogIn,
  LogOut,
} from "lucide-react";
import LoginModal from "@/components/LoginModal";
import AuthGate from "@/components/AuthGate";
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
import TimeMachineView from "@/components/TimeMachineView";
import ResourcePolicyLab from "@/components/ResourcePolicyLab";
import JanSignalAlerts from "@/components/JanSignalAlerts";

type TabKey =
  | "command"
  | "time_machine"
  | "root_cause"
  | "digital_twin"
  | "forecast"
  | "what_if"
  | "resources"
  | "investigator"
  | "ledger"
  | "jan_signal"
  | "governance";

interface NavItem {
  key: TabKey;
  label: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { key: "command", label: "Overview", group: "Monitor", icon: LayoutDashboard },
  { key: "time_machine", label: "Time Machine", group: "Monitor", icon: Clock },
  { key: "forecast", label: "Complaint Debt", group: "Monitor", icon: TrendingUp },
  { key: "root_cause", label: "Root-Cause Graph", group: "Investigate", icon: GitBranch },
  { key: "digital_twin", label: "Digital Twin & Domino", group: "Investigate", icon: Network },
  { key: "investigator", label: "AI Investigation Room", group: "Investigate", icon: Bot },
  { key: "what_if", label: "What-If Lab", group: "Act & Verify", icon: Sliders },
  { key: "resources", label: "Resources & Policy", group: "Act & Verify", icon: Briefcase },
  { key: "ledger", label: "Impact Ledger", group: "Act & Verify", icon: ClipboardCheck },
  { key: "jan_signal", label: "Jan-Signal & Alerts", group: "Governance", icon: Radio },
  { key: "governance", label: "Privacy & Audit", group: "Governance", icon: ShieldCheck },
];

const DEMO_TOUR_STEPS: { tab: TabKey; title: string; tip: string }[] = [
  { tab: "command", title: "1. Spot Emerging Hotspot", tip: "Kolar Road (BPL-KLR) is CRITICAL while control area Arera Colony stays STABLE." },
  { tab: "root_cause", title: "2. Separate Cause vs. Distractor", tip: "Pump downtime (r>0.70) & power outage correlate strongly; staff shortage (r<0.25) does not." },
  { tab: "digital_twin", title: "3. Trace Geo-Map & Domino", tip: "Explore the Leaflet infrastructure map, cross-dept Domino links, and Silent Failures." },
  { tab: "what_if", title: "4. Simulate Counterfactuals", tip: "Compare Pump Repair vs. Combined Package + Bilingual Citizen SMS preview." },
  { tab: "ledger", title: "5. Verify Real Outcomes", tip: "Approve as Collector and evaluate Difference-in-Differences impact against control." },
];

const DISTRICT_BLOCKS: Record<string, { code: string; label: string }[]> = {
  ALL: [
    { code: "BPL-KLR", label: "Kolar Road (BPL-KLR)" },
    { code: "BPL-ARE", label: "Arera Colony (Control)" },
    { code: "IND-RAU", label: "Rau (IND-RAU)" },
    { code: "GWL-MOR", label: "Morar (GWL-MOR)" },
    { code: "JBP-RNJ", label: "Ranjhi (JBP-RNJ)" },
  ],
  BPL: [
    { code: "BPL-KLR", label: "Kolar Road (BPL-KLR)" },
    { code: "BPL-ARE", label: "Arera Colony (Control)" },
  ],
  IND: [{ code: "IND-RAU", label: "Rau (IND-RAU)" }],
  GWL: [{ code: "GWL-MOR", label: "Morar (GWL-MOR)" }],
  JBP: [{ code: "JBP-RNJ", label: "Ranjhi (JBP-RNJ)" }],
};

const DEMO_ROLES = [
  { username: "collector_bpl", role: "collector", label: "Collector" },
  { username: "phe_officer", role: "dept_officer", label: "PHE Officer" },
  { username: "field_eng_klr", role: "field_engineer", label: "Engineer" },
  { username: "policy_analyst", role: "analyst", label: "Analyst" },
  { username: "gov_auditor", role: "auditor", label: "Auditor" },
];

export default function CivicPulseApp() {
  const [tab, setTab] = useState<TabKey>("command");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [loginOpen, setLoginOpen] = useState(false);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("civic-pulse-theme") : null;
    if (saved === "light" || saved === "dark") {
      setTheme(saved);
      document.documentElement.classList.toggle("dark", saved === "dark");
    }
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    localStorage.setItem("civic-pulse-theme", next);
  }
  const [district, setDistrict] = useState("BPL");
  const [block, setBlock] = useState("BPL-KLR");
  const [department, setDepartment] = useState("PHE");
  const [days, setDays] = useState(30);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any>(null);

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserSession | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const savedToken = sessionStorage.getItem("civic-pulse-token");
      const savedUser = sessionStorage.getItem("civic-pulse-user");
      if (savedToken && savedUser) {
        setToken(savedToken);
        setUser(JSON.parse(savedUser));
      }
    } catch {
      // Ignore storage errors
    } finally {
      setAuthChecked(true);
    }
  }, []);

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
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setInvestigatorData(null);
  }, [district, block, department]);

  const loadAll = useCallback(async () => {
    setLoadError(null);
    const effectiveDistrict = district === "ALL" ? "BPL" : district;
    const effectiveDept = department === "ALL" ? "PHE" : department;
    try {
      const basePromises: Promise<any>[] = [
        apiFetch<CommandOverview>(`/command/overview?district_code=${district}&department_code=${department}&days=${days}`, {}, token).then(setOverview),
        apiFetch<any[]>(`/command/notifications`, {}, token).then(setNotifications),
      ];
      if (tab === "root_cause") {
        basePromises.push(
          apiFetch<RootCauseGraphResponse>(`/root-cause/graph?district_code=${effectiveDistrict}&block_code=${block}&department_code=${effectiveDept}`, {}, token).then(setRootCause)
        );
      } else if (tab === "digital_twin") {
        basePromises.push(
          apiFetch<any>(`/digital-twin/district/${effectiveDistrict}`, {}, token).then(setTwinData)
        );
      } else if (tab === "forecast") {
        basePromises.push(
          apiFetch<any>(`/forecast/complaint-debt?district_code=${effectiveDistrict}&block_code=${block}&department_code=${effectiveDept}`, {}, token).then(setForecastData)
        );
      } else if (tab === "what_if") {
        basePromises.push(
          apiFetch<any>(`/what-if/compare?district_code=${effectiveDistrict}&block_code=${block}&department_code=${effectiveDept}`, {}, token).then(setWhatIfComp)
        );
      } else if (tab === "ledger") {
        basePromises.push(apiFetch<any[]>(`/ledger/interventions`, {}, token).then(setLedgerItems));
      } else if (tab === "governance") {
        basePromises.push(apiFetch<any[]>(`/audit/logs?limit=40`, {}, token).then(setAuditLogs));
      }
      await Promise.all(basePromises);
    } catch (err) {
      setLoadError((err as Error).message || "Unable to reach CIVIC PULSE API");
    }
  }, [tab, district, block, department, days, token]);

  useEffect(() => {
    if (!token) return;
    loadAll();
  }, [loadAll, token]);

  const handleAuthenticated = useCallback((tok: string, usr: UserSession) => {
    setToken(tok);
    setUser(usr);
    setLoadError(null);
    try {
      sessionStorage.setItem("civic-pulse-token", tok);
      sessionStorage.setItem("civic-pulse-user", JSON.stringify(usr));
    } catch {
      // Ignore storage errors
    }
  }, []);

  async function signInAs(username: string) {
    try {
      const res = await apiFetch<{ access_token: string; user: UserSession }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password: "demo123" }),
      });
      handleAuthenticated(res.access_token, res.user);
    } catch (err) {
      setLoadError((err as Error).message || "Sign-in failed");
    }
  }

  function signOut() {
    setToken(null);
    setUser(null);
    try {
      sessionStorage.removeItem("civic-pulse-token");
      sessionStorage.removeItem("civic-pulse-user");
    } catch {
      // Ignore storage errors
    }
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

  function handleSearch(q: string) {
    setSearchQuery(q);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (q.trim().length < 2) {
      setSearchResults(null);
      return;
    }
    searchTimerRef.current = setTimeout(async () => {
      try {
        const res = await apiFetch(`/command/search?q=${encodeURIComponent(q)}`, {}, token);
        setSearchResults(res);
      } catch {
        // Ignore transient search errors while typing
      }
    }, 250);
  }

  const activeNav = NAV_ITEMS.find((n) => n.key === tab) || NAV_ITEMS[0];
  const groups = ["Monitor", "Investigate", "Act & Verify", "Governance"];

  const renderSidebarContent = (onSelect?: () => void) => (
    <>
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo-icon.png"
            alt="CIVIC PULSE logo"
            className="h-9 w-9 shrink-0 rounded-xl object-cover ring-1 ring-tealpulse-500/30 shadow-sm"
          />
          <div>
            <div className="text-base font-bold tracking-tight text-slate-100">CIVIC PULSE</div>
            <p className="text-[10px] text-slate-400">MP Service Failure Intelligence</p>
          </div>
        </div>
        {onSelect && (
          <button
            type="button"
            onClick={onSelect}
            aria-label="Close navigation menu"
            className="rounded-lg p-2 text-slate-400 hover:bg-navy-800 hover:text-slate-100 md:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav aria-label="Primary navigation" className="flex-1 space-y-5 overflow-y-auto">
        {groups.map((grp) => (
          <div key={grp}>
            <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {grp}
            </div>
            <div className="space-y-0.5">
              {NAV_ITEMS.filter((i) => i.group === grp).map((item) => {
                const Icon = item.icon;
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setTab(item.key);
                      onSelect?.();
                    }}
                    aria-current={active ? "page" : undefined}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400 ${
                      active
                        ? "bg-tealpulse-500/12 text-tealpulse-300 ring-1 ring-tealpulse-500/30"
                        : "text-slate-300 hover:bg-navy-800/70 hover:text-slate-100"
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? "text-tealpulse-400" : "text-slate-400"}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-navy-950/90 p-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <UserCheck className="h-3.5 w-3.5 text-tealpulse-400" />
            <span>RBAC Session</span>
          </div>
          {user && (
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1 text-[10px] font-medium text-rose-400 hover:underline"
            >
              <LogOut className="h-3 w-3" /> Sign Out
            </button>
          )}
        </div>
        <div className="mt-1 truncate text-[11px] text-slate-400" aria-live="polite">
          {user ? `${user.full_name} · ${user.role}` : "Read-Only Viewer"}
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          {DEMO_ROLES.map((r) => {
            const isCurrent = user?.role === r.role;
            return (
              <button
                key={r.username}
                type="button"
                onClick={() => signInAs(r.username)}
                className={`min-h-[34px] rounded-lg px-2 py-1.5 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400 ${
                  isCurrent
                    ? "bg-tealpulse-500 text-white dark:text-navy-950 font-semibold"
                    : "bg-navy-800 text-slate-200 hover:bg-navy-700"
                }`}
              >
                {r.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setLoginOpen(true);
              onSelect?.();
            }}
            className="min-h-[34px] rounded-lg border border-tealpulse-500/40 bg-tealpulse-500/10 px-2 py-1.5 text-[11px] font-medium text-tealpulse-400 hover:bg-tealpulse-500/20"
          >
            Login Form...
          </button>
        </div>
      </div>
    </>
  );

  if (!authChecked) {
    return <div className="flex min-h-screen items-center justify-center bg-navy-950 text-xs text-slate-400">Loading CIVIC PULSE...</div>;
  }

  if (!token || !user) {
    return <AuthGate onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-navy-950 text-slate-900 dark:text-slate-100 md:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-tealpulse-500 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-navy-950"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside aria-label="Sidebar" className="hidden w-64 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800/70 bg-navy-900 p-4 md:flex">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80 bg-navy-900/95 px-4 py-3 backdrop-blur-md md:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-navy-950 text-slate-700 dark:text-slate-200"
          >
            <Menu className="h-5 w-5" />
          </button>
          <img
            src="/logo-icon.png"
            alt="CIVIC PULSE logo"
            className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-tealpulse-500/30"
          />
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">CIVIC PULSE</div>
            <div className="text-[11px] text-tealpulse-400">{activeNav.label}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-navy-950 text-slate-700 dark:text-slate-200"
          >
            {theme === "dark" ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-700" />}
          </button>
          <button
            type="button"
            onClick={() => setLoginOpen(true)}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-navy-950 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300"
          >
            {user ? user.role : "Sign In"}
          </button>
          <span aria-live="polite" className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-navy-950 px-2.5 py-1.5 text-[11px] text-tealpulse-300">
            <Bell className="h-3.5 w-3.5" />
            {notifications.length}
          </span>
        </div>
      </header>

      {/* Mobile Slide-over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="fixed inset-0 bg-black/65 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-slate-200 dark:border-slate-800 bg-navy-900 p-4">
            {renderSidebarContent(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      <main id="main-content" className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">
        <div className="mx-auto max-w-7xl space-y-5">
          {/* Top Context & Filter Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 dark:border-slate-800/70 bg-navy-900/95 p-3.5 sm:p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-base font-semibold text-slate-100 sm:text-lg">{activeNav.label}</h1>
                <span className="badge-synthetic">Synthetic MP Demo</span>
                <button
                  type="button"
                  onClick={() => {
                    setDistrict("BPL");
                    setBlock("BPL-KLR");
                    setDepartment("PHE");
                    setTab(DEMO_TOUR_STEPS[0].tab);
                    setTourStep(0);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-tealpulse-500/40 bg-tealpulse-500/15 px-2.5 py-0.5 text-[11px] font-medium text-tealpulse-300 hover:bg-tealpulse-500/25"
                >
                  <Compass className="h-3 w-3" /> 60s Demo Tour
                </button>
              </div>

              <div className="flex w-full items-center gap-2 sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    aria-label="Global search across grievances, assets, and hypotheses"
                    value={searchQuery}
                    onChange={(e) => handleSearch(e.target.value)}
                    placeholder="Search pump, Kolar, पानी..."
                    className="h-9 w-full rounded-xl border border-slate-700/80 bg-navy-950 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400"
                  />
                </div>
                <span
                  aria-live="polite"
                  className="hidden h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-navy-950 px-3 text-xs text-tealpulse-300 md:inline-flex"
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span>{notifications.length} Alerts</span>
                </span>
                <button
                  type="button"
                  onClick={() => setLoginOpen(true)}
                  className="hidden h-9 items-center gap-1.5 rounded-xl border border-tealpulse-500/40 bg-tealpulse-500/10 px-3 text-xs font-medium text-tealpulse-300 hover:bg-tealpulse-500/20 md:inline-flex"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>{user ? user.role : "Sign In"}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                  title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
                  className="hidden h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-navy-950 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-navy-800 md:inline-flex"
                >
                  {theme === "dark" ? (
                    <>
                      <Sun className="h-3.5 w-3.5 text-amber-400" />
                      <span>Light</span>
                    </>
                  ) : (
                    <>
                      <Moon className="h-3.5 w-3.5 text-slate-700" />
                      <span>Dark</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <select
                aria-label="Filter by district"
                value={district}
                onChange={(e) => {
                  const nextDist = e.target.value;
                  setDistrict(nextDist);
                  const blocks = DISTRICT_BLOCKS[nextDist] || DISTRICT_BLOCKS.BPL;
                  setBlock(blocks[0].code);
                }}
                className="h-9 rounded-xl border border-slate-700/80 bg-navy-950 px-3 text-xs text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400"
              >
                <option value="ALL">All MP Districts</option>
                <option value="BPL">Bhopal (BPL)</option>
                <option value="IND">Indore (IND)</option>
                <option value="GWL">Gwalior (GWL)</option>
                <option value="JBP">Jabalpur (JBP)</option>
              </select>
              <select
                aria-label="Filter by block"
                value={block}
                onChange={(e) => setBlock(e.target.value)}
                className="h-9 rounded-xl border border-slate-700/80 bg-navy-950 px-3 text-xs text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400"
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
                className="h-9 rounded-xl border border-slate-700/80 bg-navy-950 px-3 text-xs text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400"
              >
                <option value="ALL">All Departments</option>
                <option value="PHE">PHE (Water)</option>
                <option value="ENERGY">MP Power</option>
                <option value="HEALTH">Public Health</option>
                <option value="FOOD">Food & PDS</option>
              </select>
              <select
                aria-label="Filter by time range"
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="h-9 rounded-xl border border-slate-700/80 bg-navy-950 px-3 text-xs text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400"
              >
                <option value={14}>Last 14 Days</option>
                <option value={30}>Last 30 Days</option>
                <option value={45}>Last 45 Days</option>
              </select>
            </div>
          </div>

          {loadError && (
            <div className="flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={loadAll}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/20 px-3 py-1.5 font-medium text-rose-100 hover:bg-rose-500/30"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Retry
              </button>
            </div>
          )}

          {searchResults && (
            <div className="panel-card p-4 text-xs" aria-live="polite">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-tealpulse-400">
                  Matches for &ldquo;{searchResults.query}&rdquo;
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSearchResults(null);
                  }}
                  className="text-slate-400 hover:text-slate-200"
                >
                  Clear
                </button>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-navy-950 px-3 py-2">Hypotheses: {searchResults.hypotheses.length}</div>
                <div className="rounded-lg bg-navy-950 px-3 py-2">Assets: {searchResults.assets.length}</div>
                <div className="rounded-lg bg-navy-950 px-3 py-2">Grievances: {searchResults.grievances.length}</div>
              </div>
            </div>
          )}

          {tourStep !== null && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-tealpulse-500/40 bg-tealpulse-500/10 px-4 py-3 text-xs">
              <div>
                <div className="font-semibold text-tealpulse-300">{DEMO_TOUR_STEPS[tourStep].title}</div>
                <div className="text-slate-200">{DEMO_TOUR_STEPS[tourStep].tip}</div>
              </div>
              <div className="flex items-center gap-2">
                {tourStep < DEMO_TOUR_STEPS.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      const next = tourStep + 1;
                      setTourStep(next);
                      setTab(DEMO_TOUR_STEPS[next].tab);
                    }}
                    className="rounded-lg bg-tealpulse-600 px-3 py-1.5 font-semibold text-white hover:bg-tealpulse-500"
                  >
                    Next Step →
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setTourStep(null)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500"
                  >
                    Finish Tour
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTourStep(null)}
                  className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-slate-300 hover:bg-navy-800"
                >
                  Close
                </button>
              </div>
            </div>
          )}

          <div key={tab} className="animate-tab-enter">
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
            {tab === "time_machine" && (
              <TimeMachineView
                districtCode={district === "ALL" ? "BPL" : district}
                blockCode={block}
                departmentCode={department === "ALL" ? "PHE" : department}
              />
            )}
            {tab === "root_cause" && <RootCauseGraph data={rootCause} token={token} onRefresh={loadAll} />}
            {tab === "digital_twin" && (
              <DigitalTwinMap districtCode={district === "ALL" ? "BPL" : district} token={token} twinData={twinData} />
            )}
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
            {tab === "resources" && (
              <ResourcePolicyLab
                districtCode={district === "ALL" ? "BPL" : district}
                departmentCode={department}
                token={token}
              />
            )}
            {tab === "investigator" && (
              <AIInvestigator
                data={investigatorData}
                districtCode={district === "ALL" ? "BPL" : district}
                blockCode={block}
                departmentCode={department === "ALL" ? "PHE" : department}
                onRun={runInvestigator}
                loading={investigatorLoading}
              />
            )}
            {tab === "ledger" && <InterventionLedger items={ledgerItems} token={token} onRefresh={loadAll} />}
            {tab === "jan_signal" && (
              <JanSignalAlerts
                districtCode={district}
                blockCode={block}
                departmentCode={department}
                token={token}
                onUpdated={loadAll}
              />
            )}
            {tab === "governance" && <DataAndAudit auditLogs={auditLogs} token={token} onImported={loadAll} />}
          </div>
        </div>
      </main>

      <LoginModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onSuccess={(tok, usr) => {
          setToken(tok);
          setUser(usr);
          setLoadError(null);
        }}
      />
    </div>
  );
}
