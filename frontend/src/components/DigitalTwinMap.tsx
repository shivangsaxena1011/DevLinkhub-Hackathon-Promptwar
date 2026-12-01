"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Map, LayoutGrid, GitMerge, EyeOff } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type {
  CascadeSimulationResult,
  DigitalTwinData,
  DominoDependenciesResponse,
  SilentFailuresResponse,
} from "@/types";

const LeafletAssetMap = dynamic(() => import("@/components/LeafletAssetMap"), {
  ssr: false,
  loading: () => <div className="h-80 animate-pulse rounded-xl bg-navy-950" />,
});

interface Props {
  districtCode: string;
  token: string | null;
  twinData: DigitalTwinData | null;
}

export default function DigitalTwinMap({ districtCode, token, twinData }: Props) {
  const [cascade, setCascade] = useState<CascadeSimulationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<"map" | "grid">("map");
  const [domino, setDomino] = useState<DominoDependenciesResponse | null>(null);
  const [silent, setSilent] = useState<SilentFailuresResponse | null>(null);
  const [dominoMsg, setDominoMsg] = useState("");

  useEffect(() => {
    let active = true;
    setCascade(null);
    setDominoMsg("");
    apiFetch<DominoDependenciesResponse>(`/domino/dependencies?district_code=${districtCode}`)
      .then((res) => {
        if (active) setDomino(res);
      })
      .catch((e) => {
        if (active) setDominoMsg((e as Error).message || "Failed to load dependencies");
      });
    apiFetch<SilentFailuresResponse>(`/silent-failures?district_code=${districtCode}`)
      .then((res) => {
        if (active) setSilent(res);
      })
      .catch((e) => {
        if (active) setDominoMsg((e as Error).message || "Failed to load silent failures");
      });
    return () => {
      active = false;
    };
  }, [districtCode]);

  if (!twinData) return <div className="panel-card h-64 animate-pulse" />;

  async function runCascade(assetId: string) {
    setLoading(true);
    setDominoMsg("");
    try {
      const res = await apiFetch<CascadeSimulationResult>("/digital-twin/simulate-cascade", {
        method: "POST",
        body: JSON.stringify({ district_code: districtCode, trigger_asset_id: assetId, severity_drop: 0.85 }),
      });
      setCascade(res);
    } catch (e) {
      setDominoMsg((e as Error).message || "Failed to simulate downstream cascade");
    } finally {
      setLoading(false);
    }
  }

  async function reviewDomino(depId: string, decision: "validated" | "rejected") {
    setDominoMsg("");
    try {
      await apiFetch(
        `/domino/dependencies/${depId}/review`,
        { method: "POST", body: JSON.stringify({ decision, officer_notes: `Officer marked ${decision} in Digital Twin.` }) },
        token
      );
      setDominoMsg(`Dependency ${depId} marked ${decision}.`);
      const refreshed = await apiFetch<DominoDependenciesResponse>(`/domino/dependencies?district_code=${districtCode}`);
      setDomino(refreshed);
    } catch (e) {
      setDominoMsg(`Validation requires Officer/Collector sign-in: ${(e as Error).message}`);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="panel-card p-4 sm:p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-100 sm:text-base">Digital Twin Geo-Map & Infrastructure Topology</h2>
              <p className="text-xs text-slate-400">Simulated dependency model — click an asset to trace cascade impact</p>
            </div>
            <div className="flex rounded-xl border border-slate-800 bg-navy-950 p-1 text-xs">
              <button
                type="button"
                onClick={() => setViewMode("map")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 ${viewMode === "map" ? "bg-tealpulse-600 text-white" : "text-slate-400"}`}
              >
                <Map className="h-3.5 w-3.5" /> Map
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 ${viewMode === "grid" ? "bg-tealpulse-600 text-white" : "text-slate-400"}`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Grid
              </button>
            </div>
          </div>

          {viewMode === "map" && (
            <div className="mb-4">
              <LeafletAssetMap assets={twinData.assets} edges={twinData.dependency_edges} />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {twinData.assets.map((a) => (
              <div key={a.id} className="rounded-xl border border-slate-800 bg-navy-950/80 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-tealpulse-400">{a.asset_code}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      a.status === "failed"
                        ? "bg-rose-500/20 text-rose-300"
                        : a.status === "degraded"
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-emerald-500/20 text-emerald-300"
                    }`}
                  >
                    {a.status}
                  </span>
                </div>
                <div className="mt-1 text-sm font-medium text-slate-100">{a.name}</div>
                <div className="mt-1 text-xs text-slate-400">
                  {a.block_code} · {a.department_code} · Health {a.health_score}/100
                </div>
                <button
                  type="button"
                  onClick={() => runCascade(a.id)}
                  disabled={loading}
                  className="mt-3 min-h-[36px] w-full rounded-xl border border-tealpulse-500/40 bg-tealpulse-500/10 py-1.5 text-xs font-medium text-tealpulse-300 hover:bg-tealpulse-500/20 disabled:opacity-50"
                >
                  {loading ? "Simulating..." : "Simulate Downstream Cascade"}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="panel-card p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-slate-100 sm:text-base">Cascading Failure Propagation</h3>
          <p className="mb-4 text-xs text-slate-400">Multi-hop impact across dependent services</p>
          {!cascade ? (
            <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-xs text-slate-400">
              Select any asset to simulate downstream failure propagation.
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl bg-navy-950 p-3">
                <div className="text-slate-400">Estimated Exposed Population</div>
                <div className="text-xl font-semibold text-rose-300">{cascade.estimated_exposed_population.toLocaleString()}</div>
                <div className="mt-1 text-slate-400">Depts: {cascade.affected_departments.join(", ")}</div>
              </div>
              {cascade.affected_assets.map((aa) => (
                <div key={aa.asset_id} className="rounded-xl border border-slate-800 bg-navy-950/70 p-3">
                  <div className="flex justify-between">
                    <span className="font-medium text-slate-200">Hop {aa.cascade_hop}: {aa.name}</span>
                    <span className="font-mono text-amber-300">-{aa.estimated_service_degradation_pct}%</span>
                  </div>
                  <div className="mt-1 text-slate-400">{aa.block_code} · Projected Health: {aa.projected_health_score}/100</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Cross-Department Domino Effect Detector + Silent Failure Detector */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="panel-card space-y-3 p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <GitMerge className="h-4 w-4 text-tealpulse-400" />
            <h3 className="text-sm font-semibold text-slate-100 sm:text-base">Cross-Department Domino Effect Detector</h3>
          </div>
          {dominoMsg && <div className="rounded-lg bg-tealpulse-500/10 px-3 py-1.5 text-xs text-tealpulse-300">{dominoMsg}</div>}
          {domino?.dependencies?.map((d) => (
            <div key={d.id} className="rounded-xl border border-slate-800 bg-navy-950 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-tealpulse-400">{d.source_dept} → {d.target_dept} ({Math.round(d.confidence * 100)}%)</span>
                <span className="rounded-full bg-navy-800 px-2 py-0.5 text-[10px] uppercase">{d.validation_status}</span>
              </div>
              <p className="mt-1 text-slate-200">{d.mechanism}</p>
              <p className="mt-1 text-[11px] text-slate-400">Alt: {d.alternative_explanation}</p>
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => reviewDomino(d.id, "validated")} className="rounded-lg bg-emerald-600/80 px-2.5 py-1 text-[11px] text-white hover:bg-emerald-500">Validate</button>
                <button type="button" onClick={() => reviewDomino(d.id, "rejected")} className="rounded-lg bg-rose-600/70 px-2.5 py-1 text-[11px] text-white hover:bg-rose-500">Reject</button>
              </div>
            </div>
          ))}
        </div>

        <div className="panel-card space-y-3 p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <EyeOff className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-semibold text-slate-100 sm:text-base">Silent Failure Detector</h3>
          </div>
          <p className="text-xs text-slate-400">{silent?.guardrail}</p>
          {silent?.silent_failure_candidates?.length ? (
            silent.silent_failure_candidates.map((sf) => (
              <div key={sf.block_code} className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs">
                <div className="flex justify-between font-semibold text-amber-300">
                  <span>{sf.block_name} ({sf.district_code})</span>
                  <span>Severity {Math.round(sf.severity_score * 100)}%</span>
                </div>
                <div className="mt-1 text-slate-300">
                  {sf.degraded_assets_count} degraded assets · {sf.operational_signals_count} op signals · only {sf.grievances_per_10k} complaints/10k
                </div>
                <div className="mt-1 text-[11px] text-slate-400">{sf.uncertainty_note}</div>
              </div>
            ))
          ) : (
            <div className="rounded-xl border border-dashed border-slate-800 p-4 text-xs text-slate-400">
              {!silent ? "Checking operational indicators..." : `No silent failure anomalies detected for ${districtCode || "selected district"}.`}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
