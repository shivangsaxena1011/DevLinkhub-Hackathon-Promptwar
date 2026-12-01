"use client";

import React, { useState } from "react";
import { apiFetch } from "@/lib/api";
import type { AuditLogEntry } from "@/types";

const SAMPLE_CSV = `submitted_at,district_code,block_code,department_code,service_type,language,text,is_repeat,sla_violated
2026-12-01T10:15:00+05:30,BPL,BPL-KLR,PHE,irregular_water_supply,hi,"कोलार रोड वार्ड 81 में पानी नहीं आ रहा, कॉल करें 9826099887",1,1
2026-12-01T11:20:00+05:30,BPL,BPL-KLR,PHE,irregular_water_supply,en,"Low water pressure in Kolar Sector B. Complainant: Mohan Das, email mohan@example.com",1,0`;

interface CsvImportResult {
  rows_inserted: number;
  rows_rejected: number;
  pii_tokens_redacted: number;
}

interface PrivacyScanResult {
  tokens_redacted: number;
  safe_for_llm: boolean;
  safe_text: string;
}

export default function DataAndAudit({
  auditLogs,
  token,
  onImported,
}: {
  auditLogs: AuditLogEntry[];
  token: string | null;
  onImported: () => void;
}) {
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [result, setResult] = useState<CsvImportResult | null>(null);
  const [err, setErr] = useState("");
  const [privText, setPrivText] = useState("Citizen Ramesh Kumar called 9826055443 regarding Aadhaar 1234 5678 9012");
  const [privRes, setPrivRes] = useState<PrivacyScanResult | null>(null);
  const [privErr, setPrivErr] = useState("");

  async function scanPrivacy() {
    setPrivErr("");
    try {
      const res = await apiFetch<PrivacyScanResult>("/privacy/scan", { method: "POST", body: JSON.stringify({ text: privText }) });
      setPrivRes(res);
    } catch (e) {
      setPrivErr((e as Error).message || "Privacy scan failed");
    }
  }

  async function importCsv() {
    setErr("");
    setResult(null);
    try {
      const res = await apiFetch<CsvImportResult>(
        "/ingestion/csv",
        {
          method: "POST",
          body: JSON.stringify({
            dataset_type: "grievances",
            csv_content: csvText,
            provenance_label: "UPLOADED_CSV_DEMO",
          }),
        },
        token
      );
      setResult(res);
      onImported();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="panel-card space-y-3 p-5">
        <h3 className="text-base font-semibold text-slate-100">CSV Data Import & Automatic PII Redaction</h3>
        <p className="text-xs text-slate-400">
          Validates schema, rejects invalid blocks/departments, and automatically scrubs Indian phone numbers, emails, Gov-IDs, and prefixed names.
        </p>
        <textarea
          aria-label="CSV content to import"
          rows={6}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          className="w-full rounded-lg border border-slate-700 bg-navy-950 p-3 font-mono text-xs text-slate-200"
        />
        <button
          type="button"
          onClick={importCsv}
          className="rounded-lg bg-tealpulse-600 px-4 py-2 text-xs font-semibold text-white hover:bg-tealpulse-500"
        >
          Validate & Import CSV (Collector / Dept Officer)
        </button>
        {err && <div className="text-xs text-rose-300">{err}</div>}
        {result && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            Inserted {result.rows_inserted} rows · Rejected {result.rows_rejected} · PII Tokens Redacted:{" "}
            <strong>{result.pii_tokens_redacted}</strong>
          </div>
        )}
      </div>

      <div className="panel-card p-5">
        <h3 className="mb-3 text-base font-semibold text-slate-100">Immutable Governance Audit Log</h3>
        <div className="max-h-80 space-y-2 overflow-y-auto text-xs">
          {auditLogs.map((log) => (
            <div key={log.id} className="rounded-lg border border-slate-800 bg-navy-950/70 p-2.5">
              <div className="flex justify-between">
                <span className="font-mono font-semibold text-tealpulse-400">{log.action}</span>
                <span className="text-slate-500">{String(log.timestamp).slice(0, 19).replace("T", " ")}</span>
              </div>
              <div className="mt-0.5 text-slate-300">
                Actor: {log.actor_username} ({log.actor_role}) · Resource: {log.resource_type}/{log.resource_id}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="panel-card space-y-3 p-5 lg:col-span-2">
        <h3 className="text-base font-semibold text-slate-100">Privacy Guardian AI — Live PII & LLM-Leakage Guardrail</h3>
        <p className="text-xs text-slate-400">
          Every citizen grievance, voice transcript, and CSV row is scrubbed before ML clustering or AI Investigator synthesis.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            aria-label="Sample text for live PII redaction check"
            value={privText}
            onChange={(e) => setPrivText(e.target.value)}
            className="flex-1 rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-slate-100"
          />
          <button
            type="button"
            onClick={scanPrivacy}
            className="rounded-xl bg-tealpulse-600 px-4 py-2 text-xs font-semibold text-white hover:bg-tealpulse-500"
          >
            Test Privacy Scan
          </button>
        </div>
        {privErr && <div className="text-xs text-rose-300">{privErr}</div>}
        {privRes && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            <div>Tokens Redacted: <strong>{privRes.tokens_redacted}</strong> · Safe for LLM: <strong>{String(privRes.safe_for_llm)}</strong></div>
            <div className="mt-1 font-mono text-slate-100">{privRes.safe_text}</div>
          </div>
        )}
      </div>
    </div>
  );
}
