"use client";

import React, { useState } from "react";
import { apiFetch } from "@/lib/api";
import type { InterventionItem } from "@/types";

interface Props {
  items: InterventionItem[];
  token: string | null;
  onRefresh: () => void;
}

export default function InterventionLedger({ items, token, onRefresh }: Props) {
  const [msg, setMsg] = useState("");

  async function approve(id: string) {
    setMsg("");
    try {
      await apiFetch(
        `/ledger/interventions/${id}/approve`,
        {
          method: "POST",
          body: JSON.stringify({ approve: true, notes: "Approved by District Collector after evidence & What-If review." }),
        },
        token
      );
      setMsg(`Intervention ${id} approved and logged in audit trail.`);
      onRefresh();
    } catch (err) {
      setMsg(`Approval requires District Collector role: ${(err as Error).message}`);
    }
  }

  async function observe(id: string, mode: "simulated_success" | "simulated_no_impact") {
    setMsg("");
    try {
      const res = await apiFetch<{ outcome_verdict: string }>(
        `/ledger/interventions/${id}/observe`,
        {
          method: "POST",
          body: JSON.stringify({ observation_mode: mode }),
        },
        token
      );
      setMsg(`Post-intervention evaluation complete for ${id}: ${res.outcome_verdict}`);
      onRefresh();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-tealpulse-500/30 bg-tealpulse-500/10 px-4 py-3 text-xs text-tealpulse-200">
        <strong>Governance Rule:</strong> Human approval is required for every intervention. Post-intervention outcomes are evaluated via Difference-in-Differences against matched control blocks.
      </div>

      {msg && (
        <div className="rounded-lg border border-tealpulse-500/40 bg-navy-900 px-4 py-2 text-xs text-tealpulse-300">
          {msg}
        </div>
      )}

      {items.map((it) => (
        <div key={it.id} className="panel-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="font-mono text-xs text-tealpulse-400">
                {it.id} · {it.block_code} (Control: {it.control_block_code || "None"})
              </span>
              <h4 className="mt-1 text-base font-semibold text-slate-100">{it.title}</h4>
              <p className="text-xs text-slate-400">
                Responsible: {it.responsible_role} · Budget: ₹{Number(it.estimated_cost_inr || 0).toLocaleString()} · Window: {it.planned_start} to {it.planned_end}
              </p>
            </div>
            <div className="flex gap-2">
              <span className="rounded-full bg-navy-800 px-3 py-1 text-xs font-semibold uppercase text-slate-200">
                {it.status}
              </span>
              <span className="rounded-full border border-tealpulse-500/40 bg-tealpulse-500/10 px-3 py-1 text-xs font-semibold text-tealpulse-300">
                {it.outcome_verdict}
              </span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-lg bg-navy-950 p-3">
              <div className="font-semibold text-slate-300">Pre-Intervention Baseline</div>
              <div className="mt-1 font-mono text-slate-400">
                Daily Grievances: {it.pre_metrics?.avg_daily_grievances ?? "-"} · Repeat: {it.pre_metrics?.repeat_rate_pct ?? "-"}% · Outage: {it.pre_metrics?.avg_outage_hours ?? "-"}h
              </div>
            </div>
            <div className="rounded-lg bg-navy-950 p-3">
              <div className="font-semibold text-tealpulse-400">Post-Intervention Observed</div>
              <div className="mt-1 font-mono text-slate-200">
                Daily Grievances: {it.post_metrics?.avg_daily_grievances ?? "Pending"} · Repeat: {it.post_metrics?.repeat_rate_pct ?? "-"}% · Outage: {it.post_metrics?.avg_outage_hours ?? "-"}h
              </div>
            </div>
          </div>

          {it.did_evaluation && (
            <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <strong>Difference-in-Differences (DiD) Assessment:</strong> {it.did_evaluation.explanation}
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {it.status === "proposed" && (
              <button
                type="button"
                onClick={() => approve(it.id)}
                className="rounded-lg bg-tealpulse-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-tealpulse-500"
              >
                Approve Intervention (Collector)
              </button>
            )}
            {it.status === "approved" && (
              <>
                <button
                  type="button"
                  onClick={() => observe(it.id, "simulated_success")}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  Ingest Post-Observation (Improved Outcome Demo)
                </button>
                <button
                  type="button"
                  onClick={() => observe(it.id, "simulated_no_impact")}
                  className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
                >
                  Ingest Post-Observation (No-Impact Demo)
                </button>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
