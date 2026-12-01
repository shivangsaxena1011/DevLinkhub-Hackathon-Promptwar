"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import { Search, RefreshCw } from "lucide-react";
import { apiFetch, setUnauthorizedHandler } from "@/lib/api";
import {
  DISTRICT_BLOCKS,
  SECTIONS,
  WALKTHROUGH_STEPS,
  type SectionKey,
  type SubTabKey,
} from "@/lib/constants";
import type {
  AuditLogEntry,
  CommandOverview,
  DigitalTwinData,
  ForecastData,
  InterventionItem,
  InvestigatorData,
  NotificationItem,
  RootCauseGraphResponse,
  SearchResults,
  UserSession,
  WhatIfComparison,
} from "@/types";
import CommandDashboard from "@/components/CommandDashboard";
import LoginModal from "@/components/LoginModal";
import AuthGate from "@/components/AuthGate";
import SidebarNav from "@/components/SidebarNav";
import TopHeader from "@/components/TopHeader";

const TabFallback = () => (
  <div className="panel-card p-6 text-xs text-slate-400" role="status">
    Loading module...
  </div>
);

const RootCauseGraph = dynamic(() => import("@/components/RootCauseGraph"), { loading: TabFallback });
const DigitalTwinMap = dynamic(() => import("@/components/DigitalTwinMap"), { loading: TabFallback });
const ComplaintDebtForecast = dynamic(() => import("@/components/ComplaintDebtForecast"), { loading: TabFallback });
const WhatIfLab = dynamic(() => import("@/components/WhatIfLab"), { loading: TabFallback });
const AIInvestigator = dynamic(() => import("@/components/AIInvestigator"), { loading: TabFallback });
const InterventionLedger = dynamic(() => import("@/components/InterventionLedger"), { loading: TabFallback });
const DataAndAudit = dynamic(() => import("@/components/DataAndAudit"), { loading: TabFallback });
const TimeMachineView = dynamic(() => import("@/components/TimeMachineView"), { loading: TabFallback });
const ResourcePolicyLab = dynamic(() => import("@/components/ResourcePolicyLab"), { loading: TabFallback });
const JanSignalAlerts = dynamic(() => import("@/components/JanSignalAlerts"), { loading: TabFallback });

export default function CivicPulseApp() {
  const [section, setSection] = useState<SectionKey>("overview");
  const [subTab, setSubTab] = useState<SubTabKey>("command");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [loginOpen, setLoginOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [walkthroughStep, setWalkthroughStep] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [district, setDistrict] = useState("BPL");
  const [block, setBlock] = useState("BPL-KLR");
  const [department, setDepartment] = useState("PHE");
  const [days, setDays] = useState(30);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserSession | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [overview, setOverview] = useState<CommandOverview | null>(null);
  const [rootCause, setRootCause] = useState<RootCauseGraphResponse | null>(null);
  const [twinData, setTwinData] = useState<DigitalTwinData | null>(null);
  const [forecastData, setForecastData] = useState<ForecastData | null>(null);
  const [whatIfComp, setWhatIfComp] = useState<WhatIfComparison | null>(null);
  const [investigatorData, setInvestigatorData] = useState<InvestigatorData | null>(null);
  const [investigatorLoading, setInvestigatorLoading] = useState(false);
  const [investigatorError, setInvestigatorError] = useState<string | null>(null);
  const [ledgerItems, setLedgerItems] = useState<InterventionItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadSeqRef = useRef(0);
  const searchSeqRef = useRef(0);

  useEffect(() => {
    const savedTheme = typeof window !== "undefined" ? localStorage.getItem("civic-pulse-theme") : null;
    const isDark = savedTheme === "dark";
    setTheme(isDark ? "dark" : "light");
    document.documentElement.classList.toggle("dark", isDark);

    try {
      const savedToken = sessionStorage.getItem("civic-pulse-token");
      const savedUser = sessionStorage.getItem("civic-pulse-user");
      const savedDemo = sessionStorage.getItem("civic-pulse-demo");
      if (savedToken && savedUser) {
        setToken(savedToken);
        setUser(JSON.parse(savedUser) as UserSession);
      } else if (savedDemo === "1") {
        setDemoMode(true);
      }
    } catch {
      // Ignore storage errors
    } finally {
      setAuthChecked(true);
    }

    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  const handleUnauthorized = useCallback(() => {
    setToken(null);
    setUser(null);
    setDemoMode(false);
    setSection("overview");
    setSubTab("command");
    setSessionMessage("Your session expired or was invalid. Please sign in again or explore in read-only demo mode.");
    try {
      sessionStorage.removeItem("civic-pulse-token");
      sessionStorage.removeItem("civic-pulse-user");
      sessionStorage.removeItem("civic-pulse-demo");
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(handleUnauthorized);
    return () => setUnauthorizedHandler(null);
  }, [handleUnauthorized]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      localStorage.setItem("civic-pulse-theme", next);
      return next;
    });
  }, []);

  const handleAuthenticated = useCallback((tok: string, usr: UserSession) => {
    setToken(tok);
    setUser(usr);
    setDemoMode(false);
    setSessionMessage(null);
    setLoadError(null);
    try {
      sessionStorage.setItem("civic-pulse-token", tok);
      sessionStorage.setItem("civic-pulse-user", JSON.stringify(usr));
      sessionStorage.removeItem("civic-pulse-demo");
    } catch {
      // Ignore storage errors
    }
  }, []);

  const enterDemoMode = useCallback(() => {
    setToken(null);
    setUser(null);
    setDemoMode(true);
    setSessionMessage(null);
    try {
      sessionStorage.removeItem("civic-pulse-token");
      sessionStorage.removeItem("civic-pulse-user");
      sessionStorage.setItem("civic-pulse-demo", "1");
    } catch {
      // Ignore storage errors
    }
  }, []);

  const signOut = useCallback(() => {
    setToken(null);
    setUser(null);
    setDemoMode(false);
    setSection("overview");
    setSubTab("command");
    try {
      sessionStorage.removeItem("civic-pulse-token");
      sessionStorage.removeItem("civic-pulse-user");
      sessionStorage.removeItem("civic-pulse-demo");
    } catch {
      // Ignore storage errors
    }
  }, []);

  const navigateTo = useCallback((sec: SectionKey, sub?: SubTabKey) => {
    const targetSec = SECTIONS.find((s) => s.key === sec) || SECTIONS[0];
    setSection(targetSec.key);
    setSubTab(sub || targetSec.subTabs[0].key);
    setMobileMenuOpen(false);
    setAlertsOpen(false);
  }, []);

  useEffect(() => {
    setInvestigatorData(null);
    setInvestigatorError(null);
  }, [district, block, department]);

  const loadData = useCallback(async () => {
    const reqId = ++loadSeqRef.current;
    setLoadError(null);
    const effectiveDistrict = district === "ALL" ? "BPL" : district;
    const effectiveDept = department === "ALL" ? "PHE" : department;
    try {
      const [ov, notifs, twin, rc, fc, wi, led, aud] = await Promise.all([
        apiFetch<CommandOverview>(
          `/command/overview?district_code=${district}&department_code=${department}&days=${days}`,
          {},
          token
        ),
        apiFetch<NotificationItem[]>(`/command/notifications`, {}, token),
        subTab === "command" || subTab === "infra_map"
          ? apiFetch<DigitalTwinData>(`/digital-twin/district/${effectiveDistrict}`, {}, token)
          : Promise.resolve(null),
        subTab === "rc_graph"
          ? apiFetch<RootCauseGraphResponse>(
              `/root-cause/graph?district_code=${effectiveDistrict}&block_code=${block}&department_code=${effectiveDept}`,
              {},
              token
            )
          : Promise.resolve(null),
        subTab === "complaint_debt"
          ? apiFetch<ForecastData>(
              `/forecast/complaint-debt?district_code=${effectiveDistrict}&block_code=${block}&department_code=${effectiveDept}`,
              {},
              token
            )
          : Promise.resolve(null),
        subTab === "what_if"
          ? apiFetch<WhatIfComparison>(
              `/what-if/compare?district_code=${effectiveDistrict}&block_code=${block}&department_code=${effectiveDept}`,
              {},
              token
            )
          : Promise.resolve(null),
        subTab === "ledger"
          ? apiFetch<InterventionItem[]>(`/ledger/interventions`, {}, token)
          : Promise.resolve(null),
        subTab === "privacy_audit"
          ? apiFetch<AuditLogEntry[]>(`/audit/logs?limit=40`, {}, token)
          : Promise.resolve(null),
      ]);
      if (reqId !== loadSeqRef.current) return;
      setOverview(ov);
      setNotifications(notifs);
      if (twin) setTwinData(twin);
      if (rc) setRootCause(rc);
      if (fc) setForecastData(fc);
      if (wi) setWhatIfComp(wi);
      if (led) setLedgerItems(led);
      if (aud) setAuditLogs(aud);
    } catch (err) {
      if (reqId !== loadSeqRef.current) return;
      setLoadError((err as Error).message || "Unable to reach CIVIC PULSE API");
    }
  }, [subTab, district, block, department, days, token]);

  useEffect(() => {
    if (!token && !demoMode) return;
    loadData();
  }, [loadData, token, demoMode]);

  async function runInvestigator() {
    setInvestigatorLoading(true);
    setInvestigatorError(null);
    try {
      const res = await apiFetch<InvestigatorData>(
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
    } catch (err) {
      setInvestigatorError((err as Error).message || "Failed to run multi-agent investigation");
    } finally {
      setInvestigatorLoading(false);
    }
  }

  function handleSearch(q: string) {
    setSearchQuery(q);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (q.trim().length < 2) {
      searchSeqRef.current++;
      setSearchResults(null);
      setSearchLoading(false);
      return;
    }
    setSearchLoading(true);
    const reqId = ++searchSeqRef.current;
    searchTimerRef.current = setTimeout(async () => {
      try {
        const res = await apiFetch<SearchResults>(`/command/search?q=${encodeURIComponent(q)}`, {}, token);
        if (reqId === searchSeqRef.current) setSearchResults(res);
      } catch {
        if (reqId === searchSeqRef.current) {
          setSearchResults({ error: true, hypotheses: [], assets: [], grievances: [] });
        }
      } finally {
        if (reqId === searchSeqRef.current) setSearchLoading(false);
      }
    }, 250);
  }

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-navy-950 text-xs text-slate-400">
        Loading CIVIC PULSE...
      </div>
    );
  }

  if (!token && !demoMode) {
    return (
      <AuthGate
        onAuthenticated={handleAuthenticated}
        onExploreDemo={enterDemoMode}
        sessionMessage={sessionMessage}
      />
    );
  }

  const currentSection = SECTIONS.find((s) => s.key === section) || SECTIONS[0];

  return (
    <div className="flex min-h-screen flex-col bg-navy-950 text-[#172033] dark:text-slate-100 md:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#1E3A5F] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <SidebarNav
        section={section}
        onNavigate={navigateTo}
        mobileMenuOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex flex-1 flex-col min-w-0">
        <TopHeader
          sectionLabel={currentSection.label}
          user={user}
          notifications={notifications}
          alertsOpen={alertsOpen}
          setAlertsOpen={setAlertsOpen}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onStartWalkthrough={() => {
            setDistrict("BPL");
            setBlock("BPL-KLR");
            setDepartment("PHE");
            navigateTo(WALKTHROUGH_STEPS[0].section, WALKTHROUGH_STEPS[0].subTab);
            setWalkthroughStep(0);
          }}
          onOpenLogin={() => setLoginOpen(true)}
          onSignOut={signOut}
          onInvestigateAlert={(blockCode) => {
            if (blockCode) {
              const dist = blockCode.split("-")[0];
              if (DISTRICT_BLOCKS[dist]) setDistrict(dist);
              setBlock(blockCode);
            }
            navigateTo("interventions", "alerts_voice");
          }}
          onManageAllAlerts={() => navigateTo("interventions", "alerts_voice")}
        />

        <main id="main-content" className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          <div className="mx-auto max-w-7xl space-y-4">
            <div className="panel-card p-3 sm:p-3.5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                {currentSection.subTabs.length > 1 ? (
                  <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Section views">
                    {currentSection.subTabs.map((st) => (
                      <button
                        key={st.key}
                        type="button"
                        role="tab"
                        aria-selected={subTab === st.key}
                        onClick={() => setSubTab(st.key)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                          subTab === st.key
                            ? "bg-[#1E3A5F] text-white"
                            : "bg-navy-800 text-slate-300 hover:text-slate-100"
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs font-medium text-slate-400">
                    {user
                      ? `Signed in as ${user.full_name} (${user.role})`
                      : "Read-Only Demo Session — sign in via header to approve or edit"}
                  </div>
                )}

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
                    className="h-8 rounded-lg border border-slate-300 bg-navy-950 px-2.5 text-xs text-slate-100 dark:border-slate-700"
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
                    className="h-8 rounded-lg border border-slate-300 bg-navy-950 px-2.5 text-xs text-slate-100 dark:border-slate-700"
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
                    className="h-8 rounded-lg border border-slate-300 bg-navy-950 px-2.5 text-xs text-slate-100 dark:border-slate-700"
                  >
                    <option value="ALL">All Departments</option>
                    <option value="PHE">PHE (Water)</option>
                    <option value="ENERGY">MP Power</option>
                    <option value="HEALTH">Public Health</option>
                    <option value="FOOD">Food &amp; PDS</option>
                  </select>
                  <select
                    aria-label="Filter by time range"
                    value={days}
                    onChange={(e) => setDays(Number(e.target.value))}
                    className="h-8 rounded-lg border border-slate-300 bg-navy-950 px-2.5 text-xs text-slate-100 dark:border-slate-700"
                  >
                    <option value={14}>14 Days</option>
                    <option value={30}>30 Days</option>
                    <option value={45}>45 Days</option>
                  </select>
                  <div className="relative w-full sm:w-52">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      aria-label="Global search across grievances, assets, and hypotheses"
                      value={searchQuery}
                      onChange={(e) => handleSearch(e.target.value)}
                      placeholder="Search pump, Kolar, पानी..."
                      className="h-8 w-full rounded-lg border border-slate-300 bg-navy-950 pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-400 dark:border-slate-700"
                    />
                  </div>
                </div>
              </div>
            </div>

            {loadError && (
              <div className="flex items-center justify-between rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
                <span>{loadError}</span>
                <button
                  type="button"
                  onClick={loadData}
                  className="inline-flex items-center gap-1 rounded-md bg-rose-500/20 px-2.5 py-1 font-medium hover:bg-rose-500/30"
                >
                  <RefreshCw className="h-3 w-3" /> Retry
                </button>
              </div>
            )}

            {walkthroughStep !== null && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-tealpulse-500/40 bg-tealpulse-500/10 px-4 py-3 text-xs">
                <div>
                  <div className="font-semibold text-tealpulse-400">{WALKTHROUGH_STEPS[walkthroughStep].title}</div>
                  <div className="text-slate-200">{WALKTHROUGH_STEPS[walkthroughStep].tip}</div>
                </div>
                <div className="flex items-center gap-2">
                  {walkthroughStep < WALKTHROUGH_STEPS.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        const next = walkthroughStep + 1;
                        setWalkthroughStep(next);
                        navigateTo(WALKTHROUGH_STEPS[next].section, WALKTHROUGH_STEPS[next].subTab);
                      }}
                      className="rounded-md bg-[#1E3A5F] px-3 py-1.5 font-semibold text-white"
                    >
                      Next Step →
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setWalkthroughStep(null)}
                      className="rounded-md bg-emerald-600 px-3 py-1.5 font-semibold text-white"
                    >
                      Complete Walkthrough
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setWalkthroughStep(null)}
                    className="rounded-md border border-slate-300 px-2.5 py-1.5 text-slate-300 dark:border-slate-700"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {(searchLoading || searchResults) && (
              <div className="panel-card p-4 text-xs" aria-live="polite">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-slate-100">
                    {searchLoading ? "Searching..." : `Search Results for "${searchQuery}"`}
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
                {searchResults?.error ? (
                  <div className="text-rose-300">Search failed. Please try again.</div>
                ) : searchResults && !searchLoading ? (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div>
                      <div className="mb-1.5 font-semibold text-slate-400">
                        Hypotheses ({searchResults.hypotheses.length})
                      </div>
                      <div className="space-y-1.5">
                        {searchResults.hypotheses.slice(0, 3).map((h) => (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => {
                              const dist = h.block_code.split("-")[0];
                              if (DISTRICT_BLOCKS[dist]) setDistrict(dist);
                              setBlock(h.block_code);
                              navigateTo("root_cause", "rc_graph");
                              setSearchResults(null);
                            }}
                            className="block w-full rounded-md border border-slate-200 bg-navy-950 p-2 text-left hover:border-tealpulse-500 dark:border-slate-800"
                          >
                            <div className="font-medium text-slate-100">{h.title}</div>
                            <div className="text-[10px] text-slate-400">
                              {h.id} · {h.block_code} · {h.officer_status}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="mb-1.5 font-semibold text-slate-400">
                        Infrastructure Assets ({searchResults.assets.length})
                      </div>
                      <div className="space-y-1.5">
                        {searchResults.assets.slice(0, 3).map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => {
                              const dist = a.district_code || a.block_code.split("-")[0];
                              if (DISTRICT_BLOCKS[dist]) setDistrict(dist);
                              if (a.block_code) setBlock(a.block_code);
                              navigateTo("root_cause", "infra_map");
                              setSearchResults(null);
                            }}
                            className="block w-full rounded-md border border-slate-200 bg-navy-950 p-2 text-left hover:border-tealpulse-500 dark:border-slate-800"
                          >
                            <div className="font-medium text-slate-100">{a.name}</div>
                            <div className="text-[10px] text-slate-400">
                              {a.asset_code} · {a.block_code} · {a.status}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="mb-1.5 font-semibold text-slate-400">
                        Grievances ({searchResults.grievances.length})
                      </div>
                      <div className="space-y-1.5">
                        {searchResults.grievances.slice(0, 3).map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => {
                              const dist = g.block_code.split("-")[0];
                              if (DISTRICT_BLOCKS[dist]) setDistrict(dist);
                              setBlock(g.block_code);
                              navigateTo("root_cause", "rc_graph");
                              setSearchResults(null);
                            }}
                            className="block w-full rounded-md border border-slate-200 bg-navy-950 p-2 text-left hover:border-tealpulse-500 dark:border-slate-800"
                          >
                            <div className="truncate font-medium text-slate-100">{g.raw_text_redacted}</div>
                            <div className="text-[10px] text-slate-400">
                              {g.id} · {g.block_code} · {g.department_code}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            )}

            <div key={subTab} className="animate-tab-enter">
              {subTab === "command" && (
                <CommandDashboard
                  overview={overview}
                  twinData={twinData}
                  onSelectHotspot={(d, b) => {
                    setDistrict(d);
                    setBlock(b);
                    navigateTo("root_cause", "rc_graph");
                  }}
                  onOpenInfrastructure={() => navigateTo("root_cause", "infra_map")}
                />
              )}
              {subTab === "rc_graph" && <RootCauseGraph data={rootCause} token={token} onRefresh={loadData} />}
              {subTab === "infra_map" && (
                <DigitalTwinMap districtCode={district === "ALL" ? "BPL" : district} token={token} twinData={twinData} />
              )}
              {subTab === "historical_replay" && (
                <TimeMachineView
                  districtCode={district === "ALL" ? "BPL" : district}
                  blockCode={block}
                  departmentCode={department === "ALL" ? "PHE" : department}
                />
              )}
              {subTab === "complaint_debt" && <ComplaintDebtForecast data={forecastData} />}
              {subTab === "what_if" && (
                <WhatIfLab
                  districtCode={district === "ALL" ? "BPL" : district}
                  blockCode={block}
                  departmentCode={department === "ALL" ? "PHE" : department}
                  comparison={whatIfComp}
                  token={token}
                  onPromoted={() => {
                    navigateTo("interventions", "ledger");
                  }}
                />
              )}
              {subTab === "resources" && (
                <ResourcePolicyLab
                  districtCode={district === "ALL" ? "BPL" : district}
                  departmentCode={department}
                  token={token}
                />
              )}
              {subTab === "ledger" && <InterventionLedger items={ledgerItems} token={token} onRefresh={loadData} />}
              {subTab === "investigator" && (
                <AIInvestigator
                  data={investigatorData}
                  districtCode={district === "ALL" ? "BPL" : district}
                  blockCode={block}
                  departmentCode={department === "ALL" ? "PHE" : department}
                  onRun={runInvestigator}
                  loading={investigatorLoading}
                  error={investigatorError}
                />
              )}
              {subTab === "alerts_voice" && (
                <JanSignalAlerts
                  districtCode={district}
                  blockCode={block}
                  departmentCode={department}
                  token={token}
                  onUpdated={loadData}
                />
              )}
              {subTab === "privacy_audit" && <DataAndAudit auditLogs={auditLogs} token={token} onImported={loadData} />}
            </div>
          </div>
        </main>
      </div>

      <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} onSuccess={handleAuthenticated} />
    </div>
  );
}
