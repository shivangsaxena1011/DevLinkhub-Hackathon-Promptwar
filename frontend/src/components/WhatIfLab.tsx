"use client";

import React, { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { apiFetch } from "@/lib/api";
import type { WhatIfResult } from "@/types";

interface Props {
  districtCode: string;
  blockCode: string;
  departmentCode: string;
  comparison: { simulation_notice: string; scenarios: WhatIfResult[] } | null;
  token: string | null;
  onPromoted: () => void;
}

export default function WhatIfLab({
  districtCode,
  blockCode,
  departmentCode,
  comparison,
  token,
  onPromoted,
}: Props) {
  const [selectedType, setSelectedType] = useState("combined_intervention");
  const [intensity, setIntensity] = useState(1.0);
  const [horizon, setHorizon] = useState(14);
  const [customResult, setCustomResult] = useState<WhatIfResult | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    setCustomResult(null);
    setMsg("");
  }, [districtCode, blockCode, departmentCode]);

  async function runScenario(save: boolean) {
    setMsg("");
    try {
      const res = await apiFetch<WhatIfResult>(
        "/what-if/simulate",
        {
          method: "POST",
          body: JSON.stringify({
            district_code: districtCode,
            block_code: blockCode,
            department_code: departmentCode,
            intervention_type: selectedType,
            horizon_days: horizon,
            intensity_multiplier: intensity,
            save_scenario: save,
          }),
        },
        token
      );
      setCustomResult(res);
      if (save) setMsg(`Saved scenario ${res.id}. You can now promote it to the Intervention Impact Ledger.`);
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  async function promoteToLedger() {
    if (!customResult?.saved) return;
    try {
      const created = await apiFetch<{ id: string }>(
        `/what-if/scenarios/${customResult.id}/promote`,
        {
          method: "POST",
          body: JSON.stringify({ responsible_role: "Executive Engineer (PHE Bhopal)" }),
        },
        token
      );
      setMsg(`Promoted to Impact Ledger as ${created.id} (Status: PROPOSED — awaiting Collector approval).`);
      onPromoted();
    } catch (err) {
      setMsg(`Promotion requires Collector or Dept Officer role: ${(err as Error).message}`);
    }
  }

  const activeChart = customResult?.daily_comparison || comparison?.scenarios[2]?.daily_comparison || [];

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
        <strong>Flagship Counterfactual Lab:</strong>{" "}
        {comparison?.simulation_notice ||
          "HYPOTHETICAL COUNTERFACTUAL SIMULATION: Not proven causal impact."}
      </div>

      {comparison && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {comparison.scenarios.map((s) => {
            const labelMap: Record<string, string> = {
              pump_repair: "Infrastructure Repair",
              backup_deployment: "Backup Deployment",
              combined_intervention: "Recommended Package",
              temporary_staff: "Staff Augmentation",
              schedule_communication: "Schedule & SMS",
            };
            const isSelected = selectedType === s.intervention_type;
            return (
              <div
                key={s.intervention_type}
                className={`panel-card p-4 sm:p-5 ${isSelected ? "ring-1 ring-tealpulse-400/50" : ""}`}
              >
                <div className="text-[11px] font-medium text-tealpulse-400">
                  {labelMap[s.intervention_type] || s.intervention_type}
                </div>
                <h4 className="mt-1 text-sm font-semibold text-slate-100">{s.name}</h4>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-navy-950 p-2.5">
                    <div className="text-slate-400">Median Reduction</div>
                    <div className="text-lg font-semibold text-tealpulse-400">
                      -{s.summary_metrics.estimated_reduction_pct_p50}%
                    </div>
                  </div>
                  <div className="rounded-xl bg-navy-950 p-2.5">
                    <div className="text-slate-400">Est. Cost (INR)</div>
                    <div className="text-lg font-semibold text-slate-100">
                      ₹{(s.estimated_cost_inr / 100000).toFixed(2)}L
                    </div>
                  </div>
                </div>
                <div className="mt-3 text-xs text-slate-400">
                  P10–P90 prevented complaints:{" "}
                  <span className="font-mono text-slate-200">
                    {s.summary_metrics.uncertainty_prevented_p10_to_p90[0]} –{" "}
                    {s.summary_metrics.uncertainty_prevented_p10_to_p90[1]}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedType(s.intervention_type);
                    setCustomResult(s);
                  }}
                  className="mt-3 min-h-[40px] w-full rounded-xl border border-tealpulse-500/40 bg-tealpulse-500/10 py-2 text-xs font-medium text-tealpulse-300 hover:bg-tealpulse-500/20"
                >
                  Inspect & Configure
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="panel-card space-y-4 p-5">
          <h3 className="text-base font-semibold text-slate-100">Configure Counterfactual Scenario</h3>
          <div>
            <label htmlFor="whatif-pkg" className="text-xs text-slate-400">Intervention Package</label>
            <select
              id="whatif-pkg"
              aria-label="Intervention Package"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-slate-100"
            >
              <option value="combined_intervention">Combined: Pump + Feeder + Tankers + SMS</option>
              <option value="pump_repair">Booster Pump Mechanical Overhaul</option>
              <option value="backup_deployment">Temporary Tankers + Mobile DG Set</option>
              <option value="temporary_staff">Deploy Temporary Field Technicians</option>
              <option value="schedule_communication">Schedule Rebalancing + Citizen SMS</option>
            </select>
          </div>
          <div>
            <label htmlFor="whatif-intensity" className="text-xs text-slate-400">Resource Intensity ({intensity.toFixed(1)}x)</label>
            <input
              id="whatif-intensity"
              aria-label="Resource Intensity"
              type="range"
              min="0.6"
              max="1.4"
              step="0.1"
              value={intensity}
              onChange={(e) => setIntensity(parseFloat(e.target.value))}
              className="mt-1 w-full accent-tealpulse-500"
            />
          </div>
          <div>
            <label htmlFor="whatif-horizon" className="text-xs text-slate-400">Horizon ({horizon} days)</label>
            <input
              id="whatif-horizon"
              aria-label="Simulation Horizon Days"
              type="range"
              min="7"
              max="28"
              step="7"
              value={horizon}
              onChange={(e) => setHorizon(parseInt(e.target.value, 10))}
              className="mt-1 w-full accent-tealpulse-500"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => runScenario(false)}
              className="flex-1 rounded-lg border border-slate-700 bg-navy-800 py-2 text-xs font-medium text-slate-100 hover:bg-navy-700"
            >
              Simulate
            </button>
            <button
              onClick={() => runScenario(true)}
              className="flex-1 rounded-lg bg-tealpulse-600 py-2 text-xs font-medium text-white hover:bg-tealpulse-500"
            >
              Save Scenario
            </button>
          </div>
          {customResult?.saved && (
            <button
              onClick={promoteToLedger}
              className="w-full rounded-lg border border-emerald-500/40 bg-emerald-500/15 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
            >
              Promote to Impact Ledger (Requires Officer Approval)
            </button>
          )}
          {msg && <div className="rounded bg-navy-950 p-2.5 text-xs text-tealpulse-300">{msg}</div>}
        </div>

        <div className="panel-card p-5 lg:col-span-2">
          <h3 className="text-base font-semibold text-slate-100">
            Baseline (No Action) vs. Counterfactual Scenario (P50 & P10–P90)
          </h3>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={activeChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" strokeOpacity={0.22} />
                <XAxis dataKey="date" stroke="#64748B" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748B" tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: "rgb(var(--navy-900))", borderColor: "rgb(var(--navy-700))", borderRadius: 8 }} />
                <Line type="monotone" dataKey="baseline_grievances" stroke="#E11D48" strokeWidth={2} name="Baseline (No Action)" isAnimationActive={false} />
                <Line type="monotone" dataKey="scenario_p50" stroke="#0F766E" strokeWidth={2.5} name="Counterfactual P50" isAnimationActive={false} />
                <Line type="monotone" dataKey="scenario_p90" stroke="#64748B" strokeDasharray="4 4" name="Conservative P90" isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          {customResult && (
            <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-lg bg-navy-950 p-3">
                <div className="font-semibold text-tealpulse-400">Explicit Model Assumptions</div>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-300">
                  {customResult.assumptions.map((a, i) => <li key={i}>{a}</li>)}
                </ul>
              </div>
              <div className="rounded-lg bg-navy-950 p-3">
                <div className="font-semibold text-amber-300">Implementation Risks</div>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-300">
                  {customResult.risks.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              </div>
              {customResult.citizen_sms_preview && (
                <div className="rounded-xl border border-tealpulse-500/30 bg-tealpulse-500/5 p-3 sm:col-span-2">
                  <div className="font-semibold text-tealpulse-300">Bilingual Citizen SMS / WhatsApp Advisory Preview</div>
                  <p className="mt-1 text-slate-200">{customResult.citizen_sms_preview.hi}</p>
                  <p className="mt-1 text-slate-400">{customResult.citizen_sms_preview.en}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
