"use client";

import React, { useEffect, useRef, useState } from "react";
import { X, Lock, User, LogIn } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useDialogFocusTrap } from "@/lib/useDialogFocusTrap";
import type { UserSession } from "@/types";

export const RBAC_ACCOUNTS = [
  {
    username: "collector_bpl",
    role: "collector",
    label: "District Collector",
    permissions: "Full access · Approve interventions · Audit logs",
  },
  {
    username: "phe_officer",
    role: "dept_officer",
    label: "Department Officer (PHE)",
    permissions: "Review hypotheses · Propose What-If · CSV import",
  },
  {
    username: "field_eng_klr",
    role: "field_engineer",
    label: "Field Engineer",
    permissions: "Post-observations · Field feedback · Alerts",
  },
  {
    username: "policy_analyst",
    role: "analyst",
    label: "Policy Analyst",
    permissions: "What-If simulations · 8-Agent Investigator · Forecasts",
  },
  {
    username: "gov_auditor",
    role: "auditor",
    label: "Governance Auditor",
    permissions: "Read-only across all ledgers & immutable Audit Logs",
  },
];

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: (token: string, user: UserSession) => void;
}

export default function LoginModal({ open, onClose, onSuccess }: Props) {
  const [username, setUsername] = useState("collector_bpl");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const modalRef = useRef<HTMLDivElement | null>(null);

  useDialogFocusTrap(open, modalRef, onClose);

  useEffect(() => {
    if (!open) {
      setPassword("");
      setError("");
    }
  }, [open]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await apiFetch<{ access_token: string; user: UserSession }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username: username.trim(), password }),
      });
      onSuccess(res.access_token, res.user);
      onClose();
    } catch (err) {
      setError((err as Error).message || "Invalid credentials");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-navy-900 p-5 shadow-2xl sm:p-6 animate-tab-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo-icon.png"
              alt="CIVIC PULSE"
              className="h-9 w-9 rounded-xl object-cover ring-1 ring-tealpulse-500/30"
            />
            <div>
              <h2 id="login-modal-title" className="text-base font-semibold text-slate-100">
                Sign In to CIVIC PULSE
              </h2>
              <p className="text-xs text-slate-400">5-Role RBAC Authentication</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close login dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-navy-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label htmlFor="login-username" className="block text-xs font-medium text-slate-300">
              Username
            </label>
            <div className="relative mt-1">
              <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="login-username"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-700 bg-navy-950 pl-9 pr-3 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-medium text-slate-300">
              Password
            </label>
            <div className="relative mt-1">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-700 bg-navy-950 pl-9 pr-3 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-tealpulse-600 text-xs font-semibold text-white transition hover:bg-tealpulse-500 disabled:opacity-50"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>{loading ? "Authenticating..." : "Sign In"}</span>
          </button>
        </form>

        <div className="mt-5 border-t border-slate-800 pt-4">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            1-Click Controlled Demo Roles
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {RBAC_ACCOUNTS.map((acc) => (
              <button
                key={acc.username}
                type="button"
                disabled={loading}
                onClick={async () => {
                  setError("");
                  setLoading(true);
                  try {
                    const res = await apiFetch<{ access_token: string; user: UserSession }>("/auth/demo-login", {
                      method: "POST",
                      body: JSON.stringify({ username: acc.username }),
                    });
                    onSuccess(res.access_token, res.user);
                    onClose();
                  } catch (err) {
                    setError((err as Error).message || "Demo login failed");
                  } finally {
                    setLoading(false);
                  }
                }}
                className={`rounded-xl border p-2.5 text-left transition ${
                  username === acc.username
                    ? "border-tealpulse-500/60 bg-tealpulse-500/10"
                    : "border-slate-800 bg-navy-950 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-slate-100">
                  <span>{acc.label}</span>
                  <span className="font-mono text-[10px] text-tealpulse-400">{acc.role}</span>
                </div>
                <div className="mt-0.5 text-[10px] text-slate-400">{acc.permissions}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
