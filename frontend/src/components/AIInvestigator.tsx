"use client";

import React from "react";

export default function AIInvestigator({
  data,
  onRun,
  loading,
}: {
  data: any;
  onRun: () => void;
  loading: boolean;
}) {
  return (
    <div className="space-y-6">
      <div className="panel-card flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            Evidence-Backed Multi-Agent AI Investigator (6 Specialized Agents)
          </h3>
          <p className="text-xs text-slate-400">
            Zero fabricated evidence or official rules · Strict database record-ID grounding · Works without paid APIs
          </p>
        </div>
        <button
          onClick={onRun}
          disabled={loading}
          className="rounded-lg bg-tealpulse-600 px-4 py-2 text-xs font-semibold text-white hover:bg-tealpulse-500 disabled:opacity-50"
        >
          {loading ? "Running 6 Agents..." : "Run Multi-Agent Investigation"}
        </button>
      </div>

      {data && (
        <>
          <div className="rounded-xl border border-tealpulse-500/30 bg-tealpulse-500/10 p-5 text-sm text-slate-100">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-tealpulse-300">{data.investigation_id} · Provider: {data.llm_provider}</span>
              <span className="font-mono text-xs text-tealpulse-300">Overall Conf: {Math.round(data.overall_confidence * 100)}%</span>
            </div>
            <p className="mt-2 text-sm text-slate-200">{data.orchestrator_synthesis}</p>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {data.agents.map((a: any) => (
              <div key={a.agent} className="panel-card p-5">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-tealpulse-400">{a.agent}</h4>
                  <span className="rounded-full bg-navy-800 px-2.5 py-0.5 font-mono text-[11px] text-slate-200">
                    {a.status} ({Math.round(a.confidence * 100)}%)
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-200">{a.summary}</p>
                {a.evidence_refs.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {a.evidence_refs.map((ref: string) => (
                      <span key={ref} className="rounded bg-navy-950 px-2 py-0.5 font-mono text-[10px] text-tealpulse-300 border border-slate-800">
                        {ref}
                      </span>
                    ))}
                  </div>
                )}
                <div className="mt-3 text-[11px] text-amber-200/90">
                  <strong>Limitations:</strong> {a.limitations.join(" ")}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  <strong>Next Steps:</strong> {a.next_steps.join(" ")}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
