"use client";

import React, { useEffect, useState } from "react";
import { Printer, Dna, BookOpen } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type {
  CivicMemoryResponse,
  FailureDnaResponse,
  InvestigatorData,
} from "@/types";

export default function AIInvestigator({
  data,
  districtCode,
  blockCode,
  departmentCode,
  onRun,
  loading,
  error,
}: {
  data: InvestigatorData | null;
  districtCode: string;
  blockCode: string;
  departmentCode: string;
  onRun: () => void;
  loading: boolean;
  error?: string | null;
}) {
  const [dna, setDna] = useState<FailureDnaResponse | null>(null);
  const [memory, setMemory] = useState<CivicMemoryResponse | null>(null);
  const [subError, setSubError] = useState("");

  useEffect(() => {
    let active = true;
    setSubError("");
    apiFetch<FailureDnaResponse>(
      `/failure-dna/match?district_code=${districtCode}&block_code=${blockCode}&department_code=${departmentCode}`
    )
      .then((res) => {
        if (active) setDna(res);
      })
      .catch((e) => {
        if (active) setSubError((e as Error).message);
      });
    apiFetch<CivicMemoryResponse>(`/civic-memory?department_code=${departmentCode}`)
      .then((res) => {
        if (active) setMemory(res);
      })
      .catch((e) => {
        if (active) setSubError((e as Error).message);
      });
    return () => {
      active = false;
    };
  }, [districtCode, blockCode, departmentCode]);

  return (
    <div className="space-y-6">
      <div className="panel-card flex flex-col items-start justify-between gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-100 sm:text-base">
            Case Investigator (8-Agent Evidence Synthesis)
          </h2>
          <p className="text-xs text-slate-400">
            Strict database record-ID grounding · Cross-agent disagreement detection · Facts vs. hypotheses
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-navy-950 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-navy-800"
          >
            <Printer className="h-3.5 w-3.5" /> Export Brief
          </button>
          <button
            type="button"
            onClick={onRun}
            disabled={loading}
            className="rounded-xl bg-tealpulse-600 px-4 py-2 text-xs font-semibold text-white hover:bg-tealpulse-500 disabled:opacity-50"
          >
            {loading ? "Running 8 Agents..." : "Run 8-Agent Investigation"}
          </button>
        </div>
      </div>

      {(error || subError) && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          {error || subError}
        </div>
      )}

      {data && (
        <>
          <div className="rounded-2xl border border-tealpulse-500/30 bg-tealpulse-500/10 p-4 text-sm text-slate-100 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs text-tealpulse-300">{data.investigation_id} · {data.llm_provider}</span>
              <span className="font-mono text-xs text-tealpulse-300">Overall Conf: {Math.round(data.overall_confidence * 100)}%</span>
            </div>
            <p className="mt-2 text-sm text-slate-200">{data.orchestrator_synthesis}</p>
            {data.disagreements && data.disagreements.length > 0 && (
              <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                <strong>Agent Disagreements Flagged:</strong>
                <ul className="mt-1 list-disc pl-4">
                  {data.disagreements.map((d: string, i: number) => <li key={i}>{d}</li>)}
                </ul>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {data.agents.map((a) => (
              <div key={a.agent} className="panel-card p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-tealpulse-400">{a.agent}</h3>
                  <span className="rounded-full bg-navy-800 px-2.5 py-0.5 font-mono text-[11px] text-slate-200">
                    {a.status} ({Math.round(a.confidence * 100)}%)
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-200">{a.summary}</p>
                {a.evidence_refs && a.evidence_refs.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {a.evidence_refs.map((ref: string) => (
                      <span key={ref} className="rounded bg-navy-950 px-2 py-0.5 font-mono text-[10px] text-tealpulse-300 border border-slate-800">
                        {ref}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {/* Failure DNA & Civic Learning Memory */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="panel-card space-y-3 p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Dna className="h-4 w-4 text-tealpulse-400" />
            <h3 className="text-sm font-semibold text-slate-100 sm:text-base">Failure DNA — Signature Matching</h3>
          </div>
          {dna?.matched_signatures?.map((m) => (
            <div key={m.id} className="rounded-xl border border-slate-800 bg-navy-950 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-100">{m.name}</span>
                <span className="font-mono font-semibold text-tealpulse-400">{Math.round(m.similarity_score * 100)}% Match</span>
              </div>
              <p className="mt-1 text-slate-400">Root Cause: {m.verified_root_cause}</p>
              <p className="mt-1 text-emerald-300">Reusable Solution: {m.recommended_intervention}</p>
            </div>
          ))}
        </div>

        <div className="panel-card space-y-3 p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-semibold text-slate-100 sm:text-base">Civic Learning Memory (Verified Precedents)</h3>
          </div>
          {memory?.memories?.map((mem) => (
            <div key={mem.id} className="rounded-xl border border-slate-800 bg-navy-950 p-3 text-xs">
              <div className="font-semibold text-slate-100">{mem.title}</div>
              <p className="mt-1 text-slate-300">{mem.measured_outcome}</p>
              <p className="mt-1 text-[11px] text-slate-400">Applicability: {mem.applicability_notes}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
