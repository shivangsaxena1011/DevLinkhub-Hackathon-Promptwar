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
import type { CommandOverview } from "@/types";

interface Props {
  overview: CommandOverview | null;
  onSelectHotspot: (district: string, block: string) => void;
}

export default function CommandDashboard({ overview, onSelectHotspot }: Props) {
  if (!overview) {
    return <div className="p-6 text-slate-400">Loading Command Intelligence Centre...</div>;
  }

  const k = overview.kpis;
  const cards = [
    { label: "Total Grievances (Synthetic)", value: k.total_grievances, sub: `${k.repeat_rate_pct}% repeat rate` },
    { label: "Operational Signals Linked", value: k.operational_signals, sub: `${k.total_outage_hours}h cumulative downtime` },
    { label: "SLA Violation Rate", value: `${k.sla_violation_rate_pct}%`, sub: `${k.pending_hypotheses} hypotheses awaiting review` },
    { label: "PII Tokens Auto-Redacted", value: k.pii_redacted_tokens, sub: "Phone, Gov-ID, Email & Names scrubbed" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="panel-card p-5">
            <div className="text-xs font-medium uppercase tracking-wider text-slate-400">{c.label}</div>
            <div className="mt-2 text-3xl font-semibold text-tealpulse-400">{c.value}</div>
            <div className="mt-1 text-xs text-slate-400">{c.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="panel-card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-100">Grievances vs. Operational Signals Trend</h3>
              <p className="text-xs text-slate-400">Daily alignment across selected district and department filters</p>
            </div>
            <span className="badge-synthetic">SYNTHETIC DEMO</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={overview.historical_trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="date" stroke="#64748B" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748B" tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: "#081224", borderColor: "#1E293B", color: "#E2E8F0" }} />
                <Area type="monotone" dataKey="grievances" stroke="#2DD4BF" fill="#14B8A6" fillOpacity={0.22} name="Grievances" />
                <Area type="monotone" dataKey="signals" stroke="#F59E0B" fill="#F59E0B" fillOpacity={0.14} name="Operational Signals" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel-card p-5">
          <h3 className="text-base font-semibold text-slate-100">Departmental Service Reliability</h3>
          <p className="mb-4 text-xs text-slate-400">Composite reliability index (100 = zero SLA/repeat stress)</p>
          <div className="space-y-3">
            {overview.departmental_reliability.map((d) => (
              <div key={d.code} className="rounded-lg border border-slate-800 bg-navy-950/70 p-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-200">{d.code}</span>
                  <span className="font-mono text-tealpulse-400">{d.reliability_index}/100</span>
                </div>
                <div className="mt-1 text-xs text-slate-400">{d.service_domain}</div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full bg-tealpulse-500" style={{ width: `${d.reliability_index}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="panel-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-100">Emerging Service Failure Hotspots (Aggregated Blocks)</h3>
            <p className="text-xs text-slate-400">Privacy-preserving block aggregates; click a hotspot to inspect its Root-Cause Graph</p>
          </div>
        </div>
        <div className="overflow-x-auto">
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
                        <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">CONTROL AREA</span>
                      ) : null}
                    </div>
                    <div className="text-xs text-slate-400">{h.ward_cluster}</div>
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        h.risk_tier === "CRITICAL"
                          ? "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                          : h.risk_tier === "ELEVATED"
                          ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                          : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                      }`}
                    >
                      {h.risk_tier} ({h.risk_score})
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-right font-mono">{h.grievance_count}</td>
                  <td className="py-3 pr-4 text-right font-mono">{h.signal_count}</td>
                  <td className="py-3 pr-4 text-right font-mono">{h.sla_violations}</td>
                  <td className="py-3 text-right">
                    <button
                      onClick={() => onSelectHotspot(h.district_code, h.block_code)}
                      className="rounded-lg border border-tealpulse-500/40 bg-tealpulse-500/10 px-3 py-1 text-xs font-medium text-tealpulse-300 hover:bg-tealpulse-500/20"
                    >
                      Investigate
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
