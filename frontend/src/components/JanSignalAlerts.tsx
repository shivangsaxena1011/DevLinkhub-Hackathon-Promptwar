"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Mic, BellRing, CheckCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { BroadcastAlertItem, VoiceSignalItem } from "@/types";

export default function JanSignalAlerts({
  districtCode,
  blockCode,
  departmentCode,
  token,
  onUpdated,
}: {
  districtCode: string;
  blockCode: string;
  departmentCode: string;
  token: string | null;
  onUpdated: () => void;
}) {
  const [alerts, setAlerts] = useState<BroadcastAlertItem[]>([]);
  const [voices, setVoices] = useState<VoiceSignalItem[]>([]);
  const [transcript, setTranscript] = useState("कोलार रोड सेक्टर बी में नल में पानी कम आ रहा है, संपर्क 9826011223");
  const [lang, setLang] = useState("hi");
  const [consent, setConsent] = useState(true);
  const [msg, setMsg] = useState("");

  const loadData = useCallback(async () => {
    const [a, v] = await Promise.all([
      apiFetch<{ alerts?: BroadcastAlertItem[] }>(`/alerts?district_code=${districtCode}`),
      apiFetch<{ signals?: VoiceSignalItem[] }>(`/jan-signal/voice?district_code=${districtCode}`),
    ]);
    return { alerts: a.alerts || [], signals: v.signals || [] };
  }, [districtCode]);

  useEffect(() => {
    let active = true;
    loadData()
      .then(({ alerts: nextAlerts, signals }) => {
        if (!active) return;
        setAlerts(nextAlerts);
        setVoices(signals);
      })
      .catch((e) => {
        if (active) setMsg((e as Error).message || "Failed to load alerts & voice signals");
      });
    return () => {
      active = false;
    };
  }, [loadData]);

  async function submitVoice() {
    setMsg("");
    try {
      const res = await apiFetch<VoiceSignalItem>("/jan-signal/voice", {
        method: "POST",
        body: JSON.stringify({
          district_code: districtCode === "ALL" ? "BPL" : districtCode,
          block_code: blockCode,
          department_code: departmentCode === "ALL" ? "PHE" : departmentCode,
          language: lang,
          transcript_text: transcript,
          consent_granted: consent,
          retention_days: 30,
        }),
      });
      setMsg(`Voice signal ${res.id} ingested & anonymized (${res.pii_tokens_redacted} PII tokens scrubbed).`);
      const next = await loadData();
      setAlerts(next.alerts);
      setVoices(next.signals);
      onUpdated();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function updateAlert(id: string, status: "acknowledged" | "escalated" | "closed") {
    setMsg("");
    try {
      await apiFetch(`/alerts/${id}/update`, { method: "POST", body: JSON.stringify({ status }) }, token);
      setMsg(`Alert ${id} marked ${status}.`);
      const next = await loadData();
      setAlerts(next.alerts);
      setVoices(next.signals);
      onUpdated();
    } catch (e) {
      setMsg(`Alert update requires Officer/Engineer sign-in: ${(e as Error).message}`);
    }
  }

  return (
    <div className="space-y-6">
      {msg && <div className="rounded-xl border border-tealpulse-500/40 bg-tealpulse-500/10 px-4 py-2.5 text-xs text-tealpulse-300">{msg}</div>}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Early Warning Broadcast System */}
        <div className="panel-card space-y-3 p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-slate-100 sm:text-base">Early Warning Broadcast Alerts</h2>
          </div>
          <div className="space-y-3">
            {alerts.map((a) => (
              <div key={a.id} className="rounded-xl border border-slate-800 bg-navy-950 p-3.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-slate-100">{a.title}</span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${a.severity === "CRITICAL" ? "bg-rose-500/20 text-rose-300" : "bg-amber-500/20 text-amber-300"}`}>
                    {a.severity} · {a.status}
                  </span>
                </div>
                <p className="mt-1 text-slate-400">{a.explanation}</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => updateAlert(a.id, "acknowledged")} className="rounded-lg bg-navy-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-navy-700">Acknowledge</button>
                  <button type="button" onClick={() => updateAlert(a.id, "escalated")} className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-[11px] text-amber-300 hover:bg-amber-500/30">Escalate</button>
                  <button type="button" onClick={() => updateAlert(a.id, "closed")} className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/30">
                    <CheckCircle2 className="h-3 w-3" /> Close
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Jan-Signal Voice Community Intelligence */}
        <div className="panel-card space-y-3 p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Mic className="h-4 w-4 text-tealpulse-400" />
            <h2 className="text-sm font-semibold text-slate-100 sm:text-base">Jan-Signal Voice Intelligence</h2>
          </div>
          <p className="text-xs text-slate-400">Consent-based Hindi/English voice intake with automatic PII redaction & 30-day retention.</p>
          <div className="flex items-center gap-3 text-xs">
            <select aria-label="Voice signal language" value={lang} onChange={(e) => setLang(e.target.value)} className="rounded-lg border border-slate-700 bg-navy-950 px-2.5 py-1.5">
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="en">English</option>
            </select>
            <label className="flex items-center gap-1.5 text-slate-300">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="accent-tealpulse-500" />
              Citizen Consent Granted
            </label>
          </div>
          <textarea
            aria-label="Voice signal transcript"
            rows={3}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-navy-950 p-3 text-xs text-slate-100"
          />
          <button
            type="button"
            onClick={submitVoice}
            className="w-full rounded-xl bg-tealpulse-600 py-2 text-xs font-semibold text-white hover:bg-tealpulse-500"
          >
            Submit Consented Voice Signal (Auto-Redact PII)
          </button>

          <div className="space-y-2 pt-2">
            {voices.slice(0, 4).map((v) => (
              <div key={v.id} className="rounded-xl border border-slate-800 bg-navy-950/70 p-2.5 text-xs">
                <div className="flex justify-between text-[11px] text-tealpulse-400">
                  <span>{v.id} · {v.extracted_issue}</span>
                  <span>PII Scrubbed: {v.pii_tokens_redacted}</span>
                </div>
                <div className="mt-1 text-slate-300">{v.corrected_transcript_redacted}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
