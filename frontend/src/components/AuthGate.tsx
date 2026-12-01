"use client";

import React, { useState } from "react";
import { Lock, User, UserPlus, LogIn, ShieldCheck, ArrowRight, Eye } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { UserSession } from "@/types";
import { RBAC_ACCOUNTS } from "@/components/LoginModal";

interface Props {
  onAuthenticated: (token: string, user: UserSession) => void;
  onExploreDemo: () => void;
  sessionMessage?: string | null;
}

export default function AuthGate({ onAuthenticated, onExploreDemo, sessionMessage }: Props) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [username, setUsername] = useState("collector_bpl");
  const [password, setPassword] = useState("");

  const [fullName, setFullName] = useState("");
  const [signupUser, setSignupUser] = useState("");
  const [signupPass, setSignupPass] = useState("");
  const [signupDept, setSignupDept] = useState("PHE");
  const [signupDist, setSignupDist] = useState("BPL");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await apiFetch<{ access_token: string; user: UserSession }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username: username.trim(), password }),
      });
      onAuthenticated(res.access_token, res.user);
    } catch (err) {
      setError((err as Error).message || "Invalid username or password");
    } finally {
      setLoading(false);
    }
  }

  async function quickRoleSignIn(demoUsername: string) {
    setError("");
    setLoading(true);
    try {
      const res = await apiFetch<{ access_token: string; user: UserSession }>("/auth/demo-login", {
        method: "POST",
        body: JSON.stringify({ username: demoUsername }),
      });
      onAuthenticated(res.access_token, res.user);
    } catch (err) {
      setError((err as Error).message || "Demo sign-in failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignUp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await apiFetch<{ access_token: string; user: UserSession }>("/auth/signup", {
        method: "POST",
        body: JSON.stringify({
          username: signupUser.trim(),
          full_name: fullName.trim(),
          password: signupPass,
          department_code: signupDept,
          district_code: signupDist,
        }),
      });
      onAuthenticated(res.access_token, res.user);
    } catch (err) {
      setError((err as Error).message || "Demo sign-up failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy-950 px-4 py-8 text-slate-900 dark:text-slate-100">
      <div className="grid w-full max-w-5xl grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Institutional Overview */}
        <div className="panel-card flex flex-col justify-between p-6 sm:p-8 lg:col-span-5">
          <div>
            <div className="flex items-center gap-3">
              <img
                src="/logo-icon.png"
                alt="CIVIC PULSE"
                className="h-10 w-10 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
              />
              <div>
                <div className="text-base font-bold tracking-tight text-slate-100">CIVIC PULSE</div>
                <div className="text-xs text-slate-400">Civic Operations Control Room</div>
              </div>
            </div>

            <h1 className="mt-6 text-xl font-bold leading-snug tracking-tight text-slate-100 sm:text-2xl">
              Service failure intelligence &amp; preventive decision support.
            </h1>
            <p className="mt-3 text-xs leading-relaxed text-slate-400 sm:text-sm">
              Connects citizen grievances with infrastructure telemetry to isolate root causes, simulate counterfactual
              interventions, and verify outcomes against control areas.
            </p>

            <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
              <button
                type="button"
                onClick={onExploreDemo}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#1E3A5F] bg-[#1E3A5F] px-4 text-xs font-semibold text-white transition hover:bg-[#162D4A]"
              >
                <Eye className="h-4 w-4" />
                <span>Explore Demo (Read-Only)</span>
              </button>
              <p className="mt-2 text-[11px] text-slate-400">
                Inspect all maps, root-cause graphs, forecasts, and simulations immediately without privileged write access.
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-lg border border-slate-200 bg-navy-950 p-3 text-[11px] text-slate-400 dark:border-slate-800">
            <ShieldCheck className="mb-0.5 mr-1 inline h-3.5 w-3.5 text-tealpulse-400" />
            <strong className="text-slate-200">Synthetic Demo Notice:</strong> Populated with{" "}
            <code className="text-tealpulse-400">SYNTHETIC_DEMO</code> datasets. Not connected to live government systems.
          </div>
        </div>

        {/* Right Auth Panel */}
        <div className="panel-card p-6 sm:p-8 lg:col-span-7">
          {sessionMessage && (
            <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-300">
              {sessionMessage}
            </div>
          )}

          <div className="mb-5 grid grid-cols-2 rounded-lg border border-slate-200 bg-navy-950 p-1 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError("");
              }}
              className={`flex items-center justify-center gap-2 rounded-md py-2 text-xs font-semibold transition ${
                mode === "signin"
                  ? "bg-[#1E3A5F] text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <LogIn className="h-3.5 w-3.5" /> Officer Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError("");
              }}
              className={`flex items-center justify-center gap-2 rounded-md py-2 text-xs font-semibold transition ${
                mode === "signup"
                  ? "bg-[#1E3A5F] text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" /> Demo Sign Up
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          {mode === "signin" ? (
            <div className="space-y-5">
              <form onSubmit={handleSignIn} className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="auth-username" className="mb-1 block text-xs font-medium text-slate-300">
                      Username
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="auth-username"
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className="h-9 w-full rounded-lg border border-slate-300 bg-navy-950 pl-9 pr-3 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400 dark:border-slate-700"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="auth-password" className="mb-1 block text-xs font-medium text-slate-300">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="auth-password"
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="h-9 w-full rounded-lg border border-slate-300 bg-navy-950 pl-9 pr-3 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400 dark:border-slate-700"
                      />
                    </div>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-tealpulse-600 text-xs font-semibold text-white transition hover:bg-tealpulse-500 disabled:opacity-50"
                >
                  <span>{loading ? "Authenticating..." : "Sign In to Control Room"}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </form>

              <div>
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Controlled Demo Role Accounts (1-Click Access)
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {RBAC_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.username}
                      type="button"
                      disabled={loading}
                      onClick={() => quickRoleSignIn(acc.username)}
                      className="flex flex-col items-start rounded-lg border border-slate-200 bg-navy-950 p-2.5 text-left transition hover:border-tealpulse-500/50 dark:border-slate-800"
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="text-xs font-semibold text-slate-100">{acc.label}</span>
                        <span className="rounded bg-navy-800 px-1.5 py-0.5 font-mono text-[10px] text-tealpulse-400">
                          {acc.role}
                        </span>
                      </div>
                      <span className="mt-1 text-[10px] text-slate-400">{acc.permissions}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSignUp} className="space-y-3">
              <div className="rounded-lg border border-slate-200 bg-navy-950 px-3 py-2 text-[11px] text-slate-400 dark:border-slate-800">
                Public demo registration assigns the read/simulate <strong className="text-slate-200">analyst</strong> role
                server-side. Privileged roles require provisioned credentials.
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="su-fullname" className="mb-1 block text-xs font-medium text-slate-300">
                    Full Name
                  </label>
                  <input
                    id="su-fullname"
                    type="text"
                    required
                    minLength={2}
                    placeholder="e.g., Priya Deshmukh"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-navy-950 px-3 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label htmlFor="su-username" className="mb-1 block text-xs font-medium text-slate-300">
                    Username (letters, numbers, _)
                  </label>
                  <input
                    id="su-username"
                    type="text"
                    required
                    minLength={3}
                    pattern="^[a-zA-Z0-9_]+$"
                    placeholder="e.g., priya_analyst"
                    value={signupUser}
                    onChange={(e) => setSignupUser(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-navy-950 px-3 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400 dark:border-slate-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="su-dept" className="mb-1 block text-xs font-medium text-slate-300">
                    Department Focus
                  </label>
                  <select
                    id="su-dept"
                    value={signupDept}
                    onChange={(e) => setSignupDept(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-navy-950 px-3 text-xs text-slate-100 dark:border-slate-700"
                  >
                    <option value="PHE">PHE (Water)</option>
                    <option value="ENERGY">MP Power</option>
                    <option value="HEALTH">Public Health</option>
                    <option value="FOOD">Food &amp; PDS</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="su-dist" className="mb-1 block text-xs font-medium text-slate-300">
                    District Focus
                  </label>
                  <select
                    id="su-dist"
                    value={signupDist}
                    onChange={(e) => setSignupDist(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-navy-950 px-3 text-xs text-slate-100 dark:border-slate-700"
                  >
                    <option value="BPL">Bhopal (BPL)</option>
                    <option value="IND">Indore (IND)</option>
                    <option value="GWL">Gwalior (GWL)</option>
                    <option value="JBP">Jabalpur (JBP)</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="su-pass" className="mb-1 block text-xs font-medium text-slate-300">
                  Password (min 6 chars)
                </label>
                <input
                  id="su-pass"
                  type="password"
                  required
                  minLength={6}
                  value={signupPass}
                  onChange={(e) => setSignupPass(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-navy-950 px-3 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400 dark:border-slate-700"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-tealpulse-600 text-xs font-semibold text-white transition hover:bg-tealpulse-500 disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>{loading ? "Creating Analyst Account..." : "Register Analyst Account & Enter"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
