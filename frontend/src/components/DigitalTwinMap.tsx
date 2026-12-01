"use client";

import React, { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

interface Asset {
  id: string;
  asset_code: string;
  name: string;
  asset_type: string;
  block_code: string;
  department_code: string;
  lat: number;
  lon: number;
  status: string;
  health_score: number;
  capacity_utilization: number;
  depends_on_asset_ids: string[];
}

interface Props {
  districtCode: string;
  twinData: {
    simulation_disclaimer: string;
    assets: Asset[];
    dependency_edges: { id: string; source: string; target: string }[];
  } | null;
}

export default function DigitalTwinMap({ districtCode, twinData }: Props) {
  const [cascade, setCascade] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setCascade(null);
  }, [districtCode]);

  if (!twinData) return <div className="p-6 text-slate-400">Loading Service Failure Digital Twin...</div>;

  async function runCascade(assetId: string) {
    setLoading(true);
    try {
      const res = await apiFetch("/digital-twin/simulate-cascade", {
        method: "POST",
        body: JSON.stringify({ district_code: districtCode, trigger_asset_id: assetId, severity_drop: 0.85 }),
      });
      setCascade(res);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-tealpulse-500/30 bg-tealpulse-500/10 px-4 py-3 text-xs text-tealpulse-200">
        <strong>Digital Twin Provenance:</strong> {twinData.simulation_disclaimer}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="panel-card p-5 lg:col-span-2">
          <h3 className="text-base font-semibold text-slate-100">Virtual District Infrastructure & Service Topology</h3>
          <p className="mb-4 text-xs text-slate-400">
            Click &ldquo;Simulate Cascade&rdquo; on any infrastructure node to trace multi-block downstream disruption
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {twinData.assets.map((a) => (
              <div key={a.id} className="rounded-lg border border-slate-800 bg-navy-950/80 p-4">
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
                  Block: {a.block_code} · Dept: {a.department_code} · Health: {a.health_score}/100
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Coords: {a.lat.toFixed(4)}, {a.lon.toFixed(4)}
                </div>
                <button
                  onClick={() => runCascade(a.id)}
                  disabled={loading}
                  className="mt-3 w-full rounded-lg border border-tealpulse-500/40 bg-tealpulse-500/10 py-1.5 text-xs font-medium text-tealpulse-300 hover:bg-tealpulse-500/20"
                >
                  Simulate Downstream Cascade
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="panel-card p-5">
          <h3 className="text-base font-semibold text-slate-100">Cascading Failure Propagation</h3>
          <p className="mb-4 text-xs text-slate-400">Hypothetical multi-hop impact across dependent services</p>
          {!cascade ? (
            <div className="rounded-lg border border-dashed border-slate-700 p-6 text-center text-xs text-slate-400">
              Select an asset (e.g. 33kV Kolar Feeder #7 or Booster Pump #4) to simulate downstream failure propagation.
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="rounded-lg bg-navy-950 p-3">
                <div className="text-slate-400">Estimated Exposed Population</div>
                <div className="text-xl font-semibold text-rose-300">
                  {cascade.estimated_exposed_population.toLocaleString()}
                </div>
                <div className="mt-1 text-slate-400">
                  Affected Depts: {cascade.affected_departments.join(", ")}
                </div>
              </div>
              {cascade.affected_assets.map((aa: any) => (
                <div key={aa.asset_id} className="rounded-lg border border-slate-800 bg-navy-950/70 p-3">
                  <div className="flex justify-between">
                    <span className="font-medium text-slate-200">
                      Hop {aa.cascade_hop}: {aa.name}
                    </span>
                    <span className="font-mono text-amber-300">-{aa.estimated_service_degradation_pct}%</span>
                  </div>
                  <div className="mt-1 text-slate-400">
                    Block {aa.block_code} · Projected Health: {aa.projected_health_score}/100
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
