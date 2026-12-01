"use client";

import React from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import {
  MessageSquareWarning,
  Activity,
  AlertTriangle,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";
import type { CommandOverview } from "@/types";

interface Props {
  overview: CommandOverview | null;
  onSelectHotspot: (district: string, block: string) => void;
}

export default function CommandDashboard({ overview, onSelectHotspot }: Props) {
  if (!overview) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="panel-card h-28 bg-navy-900/60" />
          ))}
        </div>
        <div className="panel-card h-72 bg-navy-900/60" />
      </div>
    );
  }

  const k = overview.kpis;
  const cards = [
    {
      label: "Grievances",
      value: k.total_grievances,
      sub: `${k.repeat_rate_pct}% repeat rate`,
      icon: MessageSquareWarning,
      accent: "text-tealpulse-400",
    },
    {
      label: "Operational Signals",
      value: k.operational_signals,
      sub: `${k.total_outage_hours}h downtime`,
      icon: Activity,
      accent: "text-amber-400",
    },
    {
      label: "SLA Breaches",
      value: `${k.sla_violation_rate_pct}%`,
      sub: `${k.pending_hypotheses} pending review`,
      icon: AlertTriangle,
      accent: "text-rose-400",
    },
    {
      label: "PII Redacted",
      value: k.pii_redacted_tokens,
      sub: "Auto-scrubbed tokens",
      icon: ShieldCheck,
      accent: "text-emerald-400",
    },
  ];

  const riskBadgeClass = (tier: string) =>
    tier === "CRITICAL"
      ? "bg-rose-500/15 text-rose-300 border border-rose-500/30"
      : tier === "ELEVATED"
      ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
      : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30";

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="panel-card p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">{c.label}</span>
                <Icon className={`h-4 w-4 ${c.accent}`} />
              </div>
              <div className="mt-2 text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">{c.value}</div>
              <div className="mt-1 text-[11px] text-slate-400">{c.sub}</div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="panel-card p-4 sm:p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-100 sm:text-base">Grievances vs. Operational Signals</h2>
              <p className="text-xs text-slate-400">Daily alignment across selected filters</p>
            </div>
          </div>
          <div className="h-56 w-full sm:h-64">
            {overview.historical_trends.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-800 text-xs text-slate-400">
                No grievance or signal records for this District + Department combination.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={overview.historical_trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis dataKey="date" stroke="#64748B" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#64748B" tick={{ fontSize: 11 }} width={32} />
                  <Tooltip contentStyle={{ backgroundColor: "#0D1526", borderColor: "#1E293B", borderRadius: 12, color: "#E2E8F0" }} />
                  <Area type="monotone" dataKey="grievances" stroke="#2DD4BF" fill="#14B8A6" fillOpacity={0.2} name="Grievances" isAnimationActive={false} />
                  <Area type="monotone" dataKey="signals" stroke="#F59E0B" fill="#F59E0B" fillOpacity={0.14} name="Operational Signals" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="panel-card p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-slate-100 sm:text-base">Service Reliability</h2>
          <p className="mb-3 text-xs text-slate-400">Departmental health (100 = optimal)</p>
          <div className="space-y-2.5">
            {overview.departmental_reliability.map((d) => (
              <div key={d.code} className="rounded-xl border border-slate-800/70 bg-navy-950/70 p-3">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-semibold text-slate-200">{d.code}</span>
                  <span className="font-mono text-tealpulse-400">{d.reliability_index}/100</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">{d.service_domain}</div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full rounded-full bg-tealpulse-500" style={{ width: `${d.reliability_index}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="panel-card p-4 sm:p-5">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-slate-100 sm:text-base">Emerging Service Failure Hotspots</h2>
          <p className="text-xs text-slate-400">Aggregated block view — tap any hotspot to inspect root causes</p>
        </div>

        {/* Mobile Card View */}
        <div className="space-y-3 md:hidden">
          {overview.hotspots.map((h) => (
            <div key={h.block_code} className="rounded-xl border border-slate-800/80 bg-navy-950/80 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-100">
                    {h.block_name}, {h.district_name}
                  </div>
                  <div className="text-[11px] text-slate-400">{h.ward_cluster}</div>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${riskBadgeClass(h.risk_tier)}`}>
                  {h.risk_tier} · {h.risk_score}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-navy-900 p-2">
                  <div className="text-[10px] text-slate-400">Grievances</div>
                  <div className="font-mono font-semibold text-slate-100">{h.grievance_count}</div>
                </div>
                <div className="rounded-lg bg-navy-900 p-2">
                  <div className="text-[10px] text-slate-400">Signals</div>
                  <div className="font-mono font-semibold text-slate-100">{h.signal_count}</div>
                </div>
                <div className="rounded-lg bg-navy-900 p-2">
                  <div className="text-[10px] text-slate-400">SLA Breach</div>
                  <div className="font-mono font-semibold text-slate-100">{h.sla_violations}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectHotspot(h.district_code, h.block_code)}
                className="mt-3 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-tealpulse-500/40 bg-tealpulse-500/10 text-xs font-medium text-tealpulse-300 hover:bg-tealpulse-500/20"
              >
                <span>Investigate Root Cause</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        {/* Desktop Table View */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <th className="py-2.5 pr-4">Location (Aggregated)</th>
                <th className="py-2.5 pr-4">Risk Tier</th>
                <th className="py-2.5 pr-4 text-right">Grievances</th>
                <th className="py-2.5 pr-4 text-right">Op. Signals</th>
                <th className="py-2.5 pr-4 text-right">SLA Breaches</th>
                <th className="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {overview.hotspots.map((h) => (
                <tr key={h.block_code} className="hover:bg-navy-800/40">
                  <td className="py-3 pr-4">
                    <div className="font-medium text-slate-100">
                      {h.block_name}, {h.district_name}
                      {h.is_control_area ? (
                        <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">CONTROL</span>
                      ) : null}
                    </div>
                    <div className="text-xs text-slate-400">{h.ward_cluster}</div>
                  </td>
                  <td className="py-3 pr-4">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${riskBadgeClass(h.risk_tier)}`}>
                      {h.risk_tier} ({h.risk_score})
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-right font-mono">{h.grievance_count}</td>
                  <td className="py-3 pr-4 text-right font-mono">{h.signal_count}</td>
                  <td className="py-3 pr-4 text-right font-mono">{h.sla_violations}</td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onSelectHotspot(h.district_code, h.block_code)}
                      className="inline-flex items-center gap-1 rounded-xl border border-tealpulse-500/40 bg-tealpulse-500/10 px-3 py-1.5 text-xs font-medium text-tealpulse-300 hover:bg-tealpulse-500/20"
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
