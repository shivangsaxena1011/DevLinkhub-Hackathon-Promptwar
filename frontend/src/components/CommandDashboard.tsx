"use client";

import React from "react";
import dynamic from "next/dynamic";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { ArrowRight } from "lucide-react";
import type { CommandOverview, InfrastructureAsset } from "@/types";

const LeafletAssetMap = dynamic(() => import("@/components/LeafletAssetMap"), {
  ssr: false,
  loading: () => <div className="h-80 animate-pulse rounded-lg bg-navy-800" />,
});

interface Props {
  overview: CommandOverview | null;
  twinData: {
    assets: InfrastructureAsset[];
    dependency_edges: { id: string; source: string; target: string }[];
  } | null;
  onSelectHotspot: (district: string, block: string) => void;
  onOpenInfrastructure: () => void;
}

export default function CommandDashboard({
  overview,
  twinData,
  onSelectHotspot,
  onOpenInfrastructure,
}: Props) {
  if (!overview) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="panel-card h-20" />
          ))}
        </div>
        <div className="panel-card h-80" />
      </div>
    );
  }

  const k = overview.kpis;
  const criticalCount = overview.hotspots.filter((h) => h.risk_tier === "CRITICAL").length;
  const atRiskAssets = (twinData?.assets || []).filter((a) => a.status !== "operational").length;

  const metrics = [
    { label: "Total Grievances", value: k.total_grievances, note: `${k.repeat_rate_pct}% repeat` },
    { label: "Critical Hotspots", value: criticalCount, note: `${overview.hotspots.length} blocks tracked`, tone: criticalCount > 0 ? "text-rose-600 dark:text-rose-400" : "" },
    { label: "SLA Breaches", value: `${k.sla_violation_rate_pct}%`, note: `${k.pending_hypotheses} hypotheses open` },
    { label: "Op. Signals", value: k.operational_signals, note: `${k.total_outage_hours}h downtime` },
    { label: "At-Risk Assets", value: atRiskAssets, note: `${(twinData?.assets || []).length} mapped nodes`, tone: atRiskAssets > 0 ? "text-amber-600 dark:text-amber-400" : "" },
    { label: "PII Redacted", value: k.pii_redacted_tokens, note: "Auto-scrubbed tokens" },
  ];

  const riskBadgeClass = (tier: string) =>
    tier === "CRITICAL"
      ? "bg-rose-500/10 text-rose-700 border border-rose-500/30 dark:text-rose-300"
      : tier === "ELEVATED"
      ? "bg-amber-500/10 text-amber-700 border border-amber-500/30 dark:text-amber-300"
      : "bg-emerald-500/10 text-emerald-700 border border-emerald-500/30 dark:text-emerald-300";

  return (
    <div className="space-y-5">
      {/* Compact Operational Metric Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {metrics.map((m) => (
          <div key={m.label} className="panel-card px-3.5 py-3">
            <div className="text-[11px] font-medium text-slate-400">{m.label}</div>
            <div className={`metric-num mt-1 text-xl font-bold tracking-tight text-slate-100 ${m.tone || ""}`}>
              {m.value}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">{m.note}</div>
          </div>
        ))}
      </div>

      {/* Map-First Layout + Operational Intelligence */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="panel-card p-4 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Operational Infrastructure &amp; Incident Map</h2>
              <p className="text-xs text-slate-400">
                Block-aggregated asset status &amp; dependency links (click markers for asset health)
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenInfrastructure}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-navy-950 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-tealpulse-500 dark:border-slate-700"
            >
              <span>Inspect Graph</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          {twinData?.assets?.length ? (
            <LeafletAssetMap assets={twinData.assets} edges={twinData.dependency_edges || []} />
          ) : (
            <div className="flex h-80 items-center justify-center rounded-lg border border-dashed border-slate-300 text-xs text-slate-400 dark:border-slate-700">
              No mapped infrastructure assets for this filter.
            </div>
          )}
        </div>

        <div className="panel-card flex flex-col justify-between p-4 lg:col-span-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Grievances vs. Operational Signals</h2>
            <p className="mb-3 text-xs text-slate-400">Daily alignment across selected district &amp; department</p>
            <div className="h-44 w-full">
              {overview.historical_trends.length === 0 ? (
                <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-300 text-xs text-slate-400 dark:border-slate-700">
                  No trend records for this filter combination.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={overview.historical_trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" strokeOpacity={0.22} />
                    <XAxis dataKey="date" stroke="#64748B" tick={{ fontSize: 10 }} />
                    <YAxis stroke="#64748B" tick={{ fontSize: 10 }} width={28} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "rgb(var(--navy-900))",
                        borderColor: "rgb(var(--navy-700))",
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <Area type="monotone" dataKey="grievances" stroke="#0F766E" fill="#14B8A6" fillOpacity={0.18} name="Grievances" isAnimationActive={false} />
                    <Area type="monotone" dataKey="signals" stroke="#D97706" fill="#F59E0B" fillOpacity={0.14} name="Op. Signals" isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
            <div className="mb-2 text-xs font-semibold text-slate-200">Departmental Service Reliability</div>
            <div className="grid grid-cols-2 gap-2">
              {overview.departmental_reliability.map((d) => (
                <div key={d.code} className="rounded-md border border-slate-200 bg-navy-950 px-2.5 py-2 dark:border-slate-800">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">{d.code}</span>
                    <span className="metric-num font-mono text-tealpulse-400">{d.reliability_index}/100</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div className="h-full rounded-full bg-tealpulse-600" style={{ width: `${d.reliability_index}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Emerging Service Failure Hotspots Table / Mobile Cards */}
      <div className="panel-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Emerging Service Failure Hotspots</h2>
            <p className="text-xs text-slate-400">Aggregated block view — select a hotspot to open Root-Cause Investigation</p>
          </div>
        </div>

        {/* Mobile Card View */}
        <div className="space-y-2.5 md:hidden">
          {overview.hotspots.map((h) => (
            <div key={h.block_code} className="rounded-lg border border-slate-200 bg-navy-950 p-3 dark:border-slate-800">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-100">
                    {h.block_name}, {h.district_name}
                  </div>
                  <div className="text-[11px] text-slate-400">{h.ward_cluster}</div>
                </div>
                <span className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold ${riskBadgeClass(h.risk_tier)}`}>
                  {h.risk_tier} · {h.risk_score}
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded bg-navy-900 p-1.5">
                  <div className="text-[10px] text-slate-400">Grievances</div>
                  <div className="metric-num font-mono font-semibold text-slate-100">{h.grievance_count}</div>
                </div>
                <div className="rounded bg-navy-900 p-1.5">
                  <div className="text-[10px] text-slate-400">Signals</div>
                  <div className="metric-num font-mono font-semibold text-slate-100">{h.signal_count}</div>
                </div>
                <div className="rounded bg-navy-900 p-1.5">
                  <div className="text-[10px] text-slate-400">SLA Breach</div>
                  <div className="metric-num font-mono font-semibold text-slate-100">{h.sla_violations}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectHotspot(h.district_code, h.block_code)}
                className="mt-2.5 flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-navy-900 text-xs font-medium text-tealpulse-400 hover:border-tealpulse-500 dark:border-slate-700"
              >
                <span>Investigate Block</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        {/* Desktop Administrative Table */}
        <div className="hidden overflow-x-auto md:block">
          <table aria-label="Emerging service failure hotspots" className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-800">
                <th scope="col" className="py-2 pr-4">Location (Aggregated)</th>
                <th scope="col" className="py-2 pr-4">Risk Tier</th>
                <th scope="col" className="py-2 pr-4 text-right">Grievances</th>
                <th scope="col" className="py-2 pr-4 text-right">Op. Signals</th>
                <th scope="col" className="py-2 pr-4 text-right">SLA Breaches</th>
                <th scope="col" className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
              {overview.hotspots.map((h) => (
                <tr key={h.block_code} className="hover:bg-navy-800/50">
                  <td className="py-2.5 pr-4">
                    <div className="font-medium text-slate-100">
                      {h.block_name}, {h.district_name}
                      {h.is_control_area ? (
                        <span className="ml-2 rounded border border-slate-300 bg-navy-800 px-1.5 py-0.5 text-[10px] text-slate-300 dark:border-slate-700">
                          CONTROL
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[11px] text-slate-400">{h.ward_cluster}</div>
                  </td>
                  <td className="py-2.5 pr-4">
                    <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${riskBadgeClass(h.risk_tier)}`}>
                      {h.risk_tier} ({h.risk_score})
                    </span>
                  </td>
                  <td className="metric-num py-2.5 pr-4 text-right font-mono">{h.grievance_count}</td>
                  <td className="metric-num py-2.5 pr-4 text-right font-mono">{h.signal_count}</td>
                  <td className="metric-num py-2.5 pr-4 text-right font-mono">{h.sla_violations}</td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onSelectHotspot(h.district_code, h.block_code)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-navy-950 px-2.5 py-1 text-xs font-medium text-tealpulse-400 hover:border-tealpulse-500 dark:border-slate-700"
                    >
                      <span>Investigate</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
