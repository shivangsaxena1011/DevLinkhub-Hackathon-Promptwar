"use client";

import React from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import type { ForecastData } from "@/types";

export default function ComplaintDebtForecast({ data }: { data: ForecastData | null }) {
  if (!data) return <div className="p-6 text-slate-400">Loading Complaint Debt Predictor...</div>;

  const combined = [
    ...data.history.slice(-20).map((h) => ({
      date: h.date.slice(5),
      actual: h.actual_grievances,
      predicted: null,
      upper_95: null,
      lower_95: null,
    })),
    ...data.forecast.map((f) => ({
      date: f.date.slice(5),
      actual: null,
      predicted: f.predicted_grievances,
      upper_95: f.upper_95,
      lower_95: f.lower_95,
    })),
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
        <strong>Forecast Notice:</strong> {data.disclaimer}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="panel-card p-4">
          <div className="text-xs text-slate-400">Projected {data.horizon_days}-Day Complaint Debt</div>
          <div className="mt-1 text-2xl font-semibold text-tealpulse-400">{data.projected_complaint_debt_total}</div>
          <div className="text-xs text-slate-400">Risk Tier: {data.risk_tier}</div>
        </div>
        <div className="panel-card p-4">
          <div className="text-xs text-slate-400">Chronological Validation MAE</div>
          <div className="mt-1 text-2xl font-semibold text-slate-100">{data.validation.mae}</div>
          <div className="text-xs text-slate-400">RMSE: {data.validation.rmse} · MAPE: {data.validation.mape_pct}%</div>
        </div>
        <div className="panel-card p-4">
          <div className="text-xs text-slate-400">Data Quality Score</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-400">{Math.round(data.data_quality.score * 100)}%</div>
          <div className="text-xs text-slate-400">Status: {data.data_quality.status}</div>
        </div>
        <div className="panel-card p-4">
          <div className="text-xs text-slate-400">Early Warning Triggers</div>
          <div className="mt-1 text-2xl font-semibold text-rose-400">{data.early_warning_signals.length}</div>
          <div className="text-xs text-slate-400">Zero-leakage expanding window</div>
        </div>
      </div>

      {data.model_comparison && (
        <div className="panel-card p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-100 sm:text-base">Prediction Confidence & Model Disagreement Engine</h3>
              <p className="text-xs text-slate-400">{data.model_comparison.confidence_note}</p>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${data.model_comparison.disagreement_status === "HIGH_DISAGREEMENT" ? "bg-amber-500/20 text-amber-300" : "bg-emerald-500/20 text-emerald-300"}`}>
              {data.model_comparison.disagreement_status} ({data.model_comparison.model_disagreement_pct}%)
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-xl bg-navy-950 p-3">
              <div className="text-slate-400">Signal-Aware Ridge</div>
              <div className="mt-1 font-mono text-base font-semibold text-tealpulse-400">{data.model_comparison.ridge_signal_aware_total}</div>
            </div>
            <div className="rounded-xl bg-navy-950 p-3">
              <div className="text-slate-400">Moving-Avg Baseline</div>
              <div className="mt-1 font-mono text-base font-semibold text-slate-200">{data.model_comparison.moving_average_baseline_total}</div>
            </div>
            <div className="col-span-2 rounded-xl bg-navy-950 p-3 sm:col-span-1">
              <div className="text-slate-400">Distribution Shift</div>
              <div className="mt-1 font-mono text-base font-semibold text-amber-300">{data.model_comparison.distribution_shift_flag ? "DETECTED" : "NONE"}</div>
            </div>
          </div>
        </div>
      )}

      <div className="panel-card p-5">
        <h3 className="text-base font-semibold text-slate-100">
          Observed Grievances & {data.horizon_days}-Day Risk Forecast (with 95% Uncertainty Band)
        </h3>
        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={combined}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" strokeOpacity={0.22} />
              <XAxis dataKey="date" stroke="#64748B" tick={{ fontSize: 11 }} />
              <YAxis stroke="#64748B" tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={{ backgroundColor: "rgb(var(--navy-900))", borderColor: "rgb(var(--navy-700))", borderRadius: 8 }} />
              <Area type="monotone" dataKey="upper_95" stroke="none" fill="#14B8A6" fillOpacity={0.14} name="95% Upper" isAnimationActive={false} />
              <Line type="monotone" dataKey="actual" stroke="#64748B" strokeWidth={2} dot={false} name="Observed" isAnimationActive={false} />
              <Line type="monotone" dataKey="predicted" stroke="#0F766E" strokeWidth={2.5} strokeDasharray="5 5" name="Risk Forecast" isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="panel-card p-5">
          <h4 className="mb-3 text-sm font-semibold text-slate-100">Explainable Feature Attributions</h4>
          <div className="space-y-2.5 text-xs">
            {data.feature_explanations.map((f) => (
              <div key={f.feature} className="rounded-lg bg-navy-950 p-3">
                <div className="flex justify-between">
                  <span className="text-slate-200">{f.feature}</span>
                  <span className="font-mono text-tealpulse-400">{f.contribution_share_pct}% share</span>
                </div>
                <div className="mt-1 text-slate-400">
                  Latest value: {f.latest_value} · Coef: {f.coefficient} ({f.direction})
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="panel-card p-5">
          <h4 className="mb-3 text-sm font-semibold text-slate-100">Active Early Warning Signals</h4>
          <div className="space-y-2.5 text-xs">
            {data.early_warning_signals.map((w, i: number) => (
              <div key={i} className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3">
                <div className="font-semibold text-rose-300">[{w.severity}] {w.signal}</div>
                <div className="mt-1 text-slate-200">{w.detail}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
