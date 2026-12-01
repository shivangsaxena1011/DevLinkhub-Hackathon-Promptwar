"use client";

import React, { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import type {
  PolicyRealityResponse,
  PolicySimulationResult,
  ResourceAllocationPlan,
} from "@/types";

export default function ResourcePolicyLab({
  districtCode,
  departmentCode,
  token,
}: {
  districtCode: string;
  departmentCode: string;
  token: string | null;
}) {
  const [budget, setBudget] = useState(1500000);
  const [techs, setTechs] = useState(12);
  const [strategy, setStrategy] = useState("risk_first");
  const [plan, setPlan] = useState<ResourceAllocationPlan | null>(null);
  const [planMsg, setPlanMsg] = useState("");

  const [newSla, setNewSla] = useState(5);
  const [staffPct, setStaffPct] = useState(15);
  const [budgetPct, setBudgetPct] = useState(10);
  const [policySim, setPolicySim] = useState<PolicySimulationResult | null>(null);
  const [reality, setReality] = useState<PolicyRealityResponse | null>(null);

  useEffect(() => {
    let active = true;
    const t = setTimeout(() => {
      apiFetch<ResourceAllocationPlan>("/resources/allocate", {
        method: "POST",
        body: JSON.stringify({ district_code: "ALL", department_code: "ALL", budget_limit_inr: budget, technician_pool: techs, strategy }),
      })
        .then((res) => {
          if (active) setPlan(res);
        })
        .catch((e) => {
          if (active) setPlanMsg((e as Error).message || "Failed to compute resource allocation");
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [budget, techs, strategy]);

  useEffect(() => {
    let active = true;
    const t = setTimeout(() => {
      apiFetch<PolicySimulationResult>("/policy/simulate", {
        method: "POST",
        body: JSON.stringify({ department_code: departmentCode === "ALL" ? "PHE" : departmentCode, new_sla_days: newSla, staffing_change_pct: staffPct, budget_change_pct: budgetPct }),
      })
        .then((res) => {
          if (active) setPolicySim(res);
        })
        .catch((e) => {
          if (active) setPlanMsg((e as Error).message || "Failed to simulate policy impact");
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [departmentCode, newSla, staffPct, budgetPct]);

  useEffect(() => {
    let active = true;
    apiFetch<PolicyRealityResponse>(`/policy/reality-check?department_code=${departmentCode}`)
      .then((res) => {
        if (active) setReality(res);
      })
      .catch((e) => {
        if (active) setPlanMsg((e as Error).message || "Failed to load policy compliance check");
      });
    return () => {
      active = false;
    };
  }, [departmentCode]);

  async function approvePlan() {
    setPlanMsg("");
    try {
      const res = await apiFetch<{ id: string }>(
        "/resources/approve",
        {
          method: "POST",
          body: JSON.stringify({ district_code: districtCode, department_code: departmentCode, budget_limit_inr: budget, technician_pool: techs, strategy }),
        },
        token
      );
      setPlanMsg(`Resource plan ${res.id} approved and logged.`);
    } catch (e) {
      setPlanMsg(`Approval requires Collector or Dept Officer sign-in: ${(e as Error).message}`);
    }
  }

  return (
    <div className="space-y-6">
      {/* Smart Resource Allocation */}
      <div className="panel-card p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-100 sm:text-base">Smart Resource Allocation Engine</h2>
            <p className="text-xs text-slate-400">Optimize technicians & budget under real constraints</p>
          </div>
          <button
            type="button"
            onClick={approvePlan}
            className="rounded-xl bg-tealpulse-600 px-4 py-2 text-xs font-semibold text-white hover:bg-tealpulse-500"
          >
            Approve Allocation Plan
          </button>
        </div>

        {planMsg && <div className="mb-3 rounded-xl border border-tealpulse-500/40 bg-tealpulse-500/10 px-3 py-2 text-xs text-tealpulse-300">{planMsg}</div>}

        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-navy-950 p-3">
            <label htmlFor="res-budget" className="text-xs text-slate-400">Budget Cap: ₹{(budget / 100000).toFixed(1)}L</label>
            <input id="res-budget" aria-label="Budget Cap" type="range" min={300000} max={3000000} step={100000} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="mt-1 w-full accent-tealpulse-500" />
          </div>
          <div className="rounded-xl bg-navy-950 p-3">
            <label htmlFor="res-techs" className="text-xs text-slate-400">Technicians: {techs}</label>
            <input id="res-techs" aria-label="Technician Pool" type="range" min={4} max={24} step={2} value={techs} onChange={(e) => setTechs(Number(e.target.value))} className="mt-1 w-full accent-tealpulse-500" />
          </div>
          <div className="rounded-xl bg-navy-950 p-3">
            <label htmlFor="res-strategy" className="text-xs text-slate-400">Strategy</label>
            <select id="res-strategy" aria-label="Allocation Strategy" value={strategy} onChange={(e) => setStrategy(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-navy-900 px-2.5 py-1.5 text-xs">
              <option value="risk_first">Risk-First (Peak Hotspots)</option>
              <option value="cost_efficiency">Cost-Efficiency (Broadest Reach)</option>
              <option value="balanced">Balanced Composite</option>
            </select>
          </div>
        </div>

        {plan && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {plan.allocations.map((a) => (
              <div key={a.block_code} className={`rounded-xl border p-3.5 text-xs ${a.funded ? "border-tealpulse-500/40 bg-navy-950" : "border-slate-800 bg-navy-950/40 opacity-65"}`}>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-100">{a.block_name} ({a.district_code})</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${a.funded ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"}`}>
                    {a.funded ? "FUNDED" : "DEFERRED"}
                  </span>
                </div>
                <div className="mt-1 text-slate-400">{a.recommended_action}</div>
                <div className="mt-2 font-mono text-[11px] text-tealpulse-400">
                  ₹{(a.estimated_cost_inr / 100000).toFixed(2)}L · {a.technicians_assigned} techs · -{a.expected_complaint_reduction_pct}% est.
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Policy Impact Simulator + Reality Checker */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="panel-card space-y-3 p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-slate-100 sm:text-base">Policy Impact Simulator</h3>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div>
              <label htmlFor="pol-sla" className="text-slate-400">SLA ({newSla}d)</label>
              <input id="pol-sla" aria-label="Target SLA Days" type="range" min={2} max={10} value={newSla} onChange={(e) => setNewSla(Number(e.target.value))} className="w-full accent-tealpulse-500" />
            </div>
            <div>
              <label htmlFor="pol-staff" className="text-slate-400">Staff ({staffPct > 0 ? `+${staffPct}` : staffPct}%)</label>
              <input id="pol-staff" aria-label="Staffing Change Percentage" type="range" min={-20} max={50} step={5} value={staffPct} onChange={(e) => setStaffPct(Number(e.target.value))} className="w-full accent-tealpulse-500" />
            </div>
            <div>
              <label htmlFor="pol-budget" className="text-slate-400">Budget ({budgetPct > 0 ? `+${budgetPct}` : budgetPct}%)</label>
              <input id="pol-budget" aria-label="Budget Change Percentage" type="range" min={-20} max={50} step={5} value={budgetPct} onChange={(e) => setBudgetPct(Number(e.target.value))} className="w-full accent-tealpulse-500" />
            </div>
          </div>
          {policySim && (
            <div className="rounded-xl bg-navy-950 p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-400">Baseline SLA Breach:</span>
                <span className="font-mono text-slate-200">{policySim.baseline.observed_sla_breach_pct}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Projected Breach:</span>
                <span className="font-mono font-semibold text-tealpulse-400">{policySim.projected.projected_sla_breach_pct}%</span>
              </div>
              <div className={`mt-2 rounded-lg px-2.5 py-1.5 ${policySim.projected.capacity_status === "OVERLOADED" ? "bg-rose-500/15 text-rose-300" : "bg-emerald-500/15 text-emerald-300"}`}>
                {policySim.projected.capacity_warning}
              </div>
            </div>
          )}
        </div>

        <div className="panel-card p-4 sm:p-5">
          <h3 className="mb-3 text-sm font-semibold text-slate-100 sm:text-base">Policy-to-Ground Reality Checker</h3>
          <div className="space-y-2.5 text-xs">
            {reality?.compliance_reports?.map((r) => (
              <div key={r.standard_id} className="rounded-xl border border-slate-800 bg-navy-950 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-100">{r.department_code} · Target {r.official_sla_days}d</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${r.deviation_tier === "SYSTEMIC_DEVIATION" ? "bg-rose-500/20 text-rose-300" : "bg-amber-500/20 text-amber-300"}`}>
                    {r.observed_compliance_pct}% Compliant
                  </span>
                </div>
                <div className="mt-1 text-slate-400">{r.required_procedure}</div>
                <div className="mt-1 text-[10px] text-slate-500">
                  Source: {r.source_document} {r.is_outdated_policy ? "· ⚠ Outdated Policy (2020)" : ""}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
