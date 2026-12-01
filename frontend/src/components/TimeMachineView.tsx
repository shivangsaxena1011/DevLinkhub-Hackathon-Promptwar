"use client";

import React, { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { Clock, Play, Pause } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface TimeMachineData {
  timeline: { date: string; grievances: number; signals: number }[];
  period_comparison: {
    baseline_avg_daily_grievances: number;
    baseline_period: string;
    recent_avg_daily_grievances: number;
    recent_period: string;
    pct_change: number;
    baseline_signals: number;
    recent_signals: number;
  };
}

export default function TimeMachineView({
  districtCode,
  blockCode,
  departmentCode,
}: {
  districtCode: string;
  blockCode: string;
  departmentCode: string;
}) {
  const [data, setData] = useState<TimeMachineData | null>(null);
  const [error, setError] = useState("");
  const [splitDays, setSplitDays] = useState(15);
  const [playIdx, setPlayIdx] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let active = true;
    setError("");
    apiFetch<TimeMachineData>(`/time-machine?district_code=${districtCode}&block_code=${blockCode}&department_code=${departmentCode}&split_days=${splitDays}`)
      .then((res) => {
        if (!active) return;
        setData(res);
        setPlayIdx(null);
        setPlaying(false);
      })
      .catch((e) => {
        if (active) setError((e as Error).message || "Failed to load Time Machine");
      });
    return () => {
      active = false;
    };
  }, [districtCode, blockCode, departmentCode, splitDays]);

  useEffect(() => {
    if (!playing || !data?.timeline?.length) return;
    const id = setInterval(() => {
      setPlayIdx((prev) => {
        const next = prev === null ? 1 : prev + 1;
        if (next >= data.timeline.length) {
          setPlaying(false);
          return data.timeline.length;
        }
        return next;
      });
    }, 280);
    return () => clearInterval(id);
  }, [playing, data]);

  if (error) return <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-300">{error}</div>;
  if (!data) return <div className="panel-card h-64 animate-pulse" />;

  const visibleTimeline = playIdx ? data.timeline.slice(0, playIdx) : data.timeline;
  const pc = data.period_comparison;

  return (
    <div className="space-y-5">
      <div className="panel-card flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div className="flex items-center gap-2.5">
          <Clock className="h-5 w-5 text-tealpulse-400" />
          <div>
            <h2 className="text-sm font-semibold text-slate-100 sm:text-base">Historical Replay</h2>
            <p className="text-xs text-slate-400">Compare baseline vs. recent period and replay failure emergence</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Comparison window days"
            value={splitDays}
            onChange={(e) => setSplitDays(Number(e.target.value))}
            className="h-9 rounded-xl border border-slate-700 bg-navy-950 px-3 text-xs text-slate-200"
          >
            <option value={7}>Compare Last 7 Days</option>
            <option value={15}>Compare Last 15 Days</option>
            <option value={21}>Compare Last 21 Days</option>
          </select>
          <button
            type="button"
            onClick={() => {
              if (!playing && (playIdx === null || playIdx >= data.timeline.length)) setPlayIdx(3);
              setPlaying(!playing);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-tealpulse-600 px-3.5 text-xs font-semibold text-white hover:bg-tealpulse-500"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{playing ? "Pause Replay" : "Play Timeline"}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="panel-card p-4">
          <div className="text-xs text-slate-400">Baseline Daily Avg</div>
          <div className="mt-1 text-2xl font-bold text-slate-100">{pc.baseline_avg_daily_grievances}/day</div>
          <div className="text-[11px] text-slate-500">{pc.baseline_period}</div>
        </div>
        <div className="panel-card p-4">
          <div className="text-xs text-slate-400">Recent Daily Avg</div>
          <div className="mt-1 text-2xl font-bold text-tealpulse-400">{pc.recent_avg_daily_grievances}/day</div>
          <div className="text-[11px] text-slate-500">{pc.recent_period}</div>
        </div>
        <div className="panel-card p-4">
          <div className="text-xs text-slate-400">Period Shift</div>
          <div className={`mt-1 text-2xl font-bold ${pc.pct_change > 20 ? "text-rose-400" : "text-emerald-400"}`}>
            {pc.pct_change > 0 ? `+${pc.pct_change}%` : `${pc.pct_change}%`}
          </div>
          <div className="text-[11px] text-slate-500">Signals: {pc.baseline_signals} → {pc.recent_signals}</div>
        </div>
      </div>

      <div className="panel-card p-4 sm:p-5">
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={visibleTimeline}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" strokeOpacity={0.22} />
              <XAxis dataKey="date" stroke="#64748B" tick={{ fontSize: 11 }} />
              <YAxis stroke="#64748B" tick={{ fontSize: 11 }} width={32} />
              <Tooltip contentStyle={{ backgroundColor: "rgb(var(--navy-900))", borderColor: "rgb(var(--navy-700))", borderRadius: 8 }} />
              <Area type="monotone" dataKey="grievances" stroke="#0F766E" fill="#14B8A6" fillOpacity={0.22} name="Grievances" isAnimationActive={false} />
              <Area type="monotone" dataKey="signals" stroke="#D97706" fill="#F59E0B" fillOpacity={0.14} name="Op. Signals" isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
