"use client";

import React, { useState } from "react";
import ReactFlow, { Background, Controls, MiniMap } from "reactflow";
import "reactflow/dist/style.css";
import type { RootCauseGraphResponse } from "@/types";
import { apiFetch } from "@/lib/api";

interface Props {
  data: RootCauseGraphResponse | null;
  token: string | null;
  onRefresh: () => void;
}

export default function RootCauseGraph({ data, token, onRefresh }: Props) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState<string>("");

  if (!data) return <div className="p-6 text-slate-400">Loading Civic Root-Cause Graph...</div>;

  const rfNodes = data.graph.nodes.map((n) => ({
    id: n.id,
    position: { x: n.position.x * 1.25, y: n.position.y * 1.15 },
    data: { label: String(n.data.label || n.id) },
    style: {
      background:
        n.type === "signal"
          ? "#0F2942"
          : n.type === "hypothesis"
          ? "#132E35"
          : "#1E1B4B",
      color: "#F1F5F9",
      border: "1px solid #14B8A6",
      borderRadius: 10,
      fontSize: 12,
      padding: 10,
      width: 230,
    },
  }));

  const rfEdges = data.graph.edges.map((e) => ({
    ...e,
    labelStyle: { fontSize: 10, fontWeight: 500 },
    labelBgStyle: { fill: "rgb(var(--navy-900))", fillOpacity: 0.92 },
    labelBgPadding: [4, 2] as [number, number],
  }));

  async function submitDecision(hypId: string, decision: "accepted" | "rejected" | "amended") {
    setStatusMsg("");
    try {
      await apiFetch(
        `/root-cause/hypotheses/${hypId}/review`,
        {
          method: "POST",
          body: JSON.stringify({
            decision,
            officer_notes: notes[hypId] || `Officer marked hypothesis as ${decision} after evidence review.`,
          }),
        },
        token
      );
      setStatusMsg(`Recorded officer decision (${decision}) for ${hypId} in audit log.`);
      onRefresh();
    } catch (err) {
      setStatusMsg(`Action requires Collector or Dept Officer sign-in: ${(err as Error).message}`);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
        <strong>Epistemic Guardrail:</strong> {data.epistemic_warning}
      </div>

      <div className="panel-card p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Interactive Causal-Candidate Graph — {data.location_label}
            </h3>
            <p className="text-xs text-slate-400">Operational Signals → Competing Hypotheses → Grievance Cluster</p>
          </div>
          <span className="badge-synthetic">REACT FLOW GRAPH</span>
        </div>
        <div className="h-80 w-full overflow-hidden rounded-lg border border-slate-200 bg-navy-950 dark:border-slate-800">
          <ReactFlow nodes={rfNodes} edges={rfEdges} fitView>
            <Background color="#94A3B8" gap={18} />
            <Controls />
            <MiniMap
              style={{ backgroundColor: "rgb(var(--navy-900))", border: "1px solid rgb(var(--navy-700))" }}
              nodeColor="#0F766E"
              maskColor="rgba(15,23,42,0.15)"
            />
          </ReactFlow>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-tealpulse-500/40 bg-tealpulse-500/10 px-4 py-2 text-xs text-tealpulse-300">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {data.hypotheses.map((h) => (
          <div key={h.id} className="panel-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="font-mono text-xs text-tealpulse-400">{h.id}</span>
                <h4 className="mt-0.5 text-sm font-semibold text-slate-100">{h.title}</h4>
              </div>
              <span className="rounded-full border border-tealpulse-500/40 bg-tealpulse-500/10 px-2.5 py-0.5 text-xs font-mono text-tealpulse-300">
                {Math.round(h.confidence_score * 100)}% conf
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-300">{h.description}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
              <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">{h.causal_status}</span>
              <span className="rounded bg-navy-800 px-2 py-0.5 text-tealpulse-300">Officer Status: {h.officer_status.toUpperCase()}</span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
                <div className="font-semibold text-emerald-300">Supporting Evidence</div>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-300">
                  {h.supporting_evidence.map((e, i) => <li key={i}>{e}</li>)}
                </ul>
              </div>
              <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-3">
                <div className="font-semibold text-rose-300">Contradicting / Missing Evidence</div>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-300">
                  {h.contradicting_evidence.map((e, i) => <li key={`c-${i}`}>{e}</li>)}
                  {h.missing_evidence.map((e, i) => <li key={`m-${i}`} className="text-amber-200">Missing: {e}</li>)}
                </ul>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={notes[h.id] || ""}
                onChange={(e) => setNotes({ ...notes, [h.id]: e.target.value })}
                placeholder="Officer review note (audited)..."
                className="flex-1 rounded-lg border border-slate-700 bg-navy-950 px-3 py-1.5 text-xs text-slate-100"
              />
              <button
                onClick={() => submitDecision(h.id, "accepted")}
                className="rounded-lg bg-tealpulse-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-tealpulse-500"
              >
                Accept
              </button>
              <button
                onClick={() => submitDecision(h.id, "rejected")}
                className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
              >
                Reject
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
