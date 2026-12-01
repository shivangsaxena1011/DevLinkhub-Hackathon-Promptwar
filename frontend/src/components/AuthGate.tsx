"use client";

import React, { useState } from "react";
import { Lock, User, UserPlus, LogIn, ShieldCheck, Sparkles, ArrowRight, CheckCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { UserSession } from "@/types";
import { RBAC_ACCOUNTS } from "@/components/LoginModal";

interface Props {
  onAuthenticated: (token: string, user: UserSession) => void;
}

export default function AuthGate({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [username, setUsername] = useState("collector_bpl");
  const [password, setPassword] = useState("demo123");

  // Demo Sign Up fields
  const [fullName, setFullName] = useState("");
  const [signupUser, setSignupUser] = useState("");
  const [signupPass, setSignupPass] = useState("demo123");
  const [signupRole, setSignupRole] = useState("dept_officer");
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
      const res = await apiFetch<{ access_token: string; user: UserSession }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username: demoUsername, password: "demo123" }),
      });
      onAuthenticated(res.access_token, res.user);
    } catch (err) {
      setError((err as Error).message || "Quick sign-in failed");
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
          role: signupRole,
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
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-navy-950 px-4 py-8 text-slate-100">
      {/* Subtle GPU-friendly ambient radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-tealpulse-500/15 blur-3xl animate-pulse"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-sky-500/10 blur-3xl"
      />

      <div className="relative z-10 grid w-full max-w-5xl grid-cols-1 gap-6 lg:grid-cols-12 animate-tab-enter">
        {/* Left Hero Panel */}
        <div className="flex flex-col justify-between rounded-3xl border border-slate-200 dark:border-slate-800/80 bg-navy-900/90 p-6 sm:p-8 lg:col-span-5">
          <div>
            <div className="flex items-center gap-3">
              <img
                src="/logo-icon.png"
                alt="CIVIC PULSE"
                className="h-11 w-11 rounded-2xl object-cover ring-1 ring-tealpulse-500/40"
              />
              <div>
                <div className="text-lg font-bold tracking-tight text-slate-100">CIVIC PULSE</div>
                <div className="text-[11px] font-medium text-tealpulse-400">Madhya Pradesh Service Intelligence</div>
              </div>
            </div>

            <div className="mt-6 inline-flex items-center gap-1.5 rounded-full border border-tealpulse-500/30 bg-tealpulse-500/10 px-3 py-1 text-[11px] font-medium text-tealpulse-300">
              <Sparkles className="h-3.5 w-3.5" /> Role-Based Command Access
            </div>

            <h1 className="mt-4 text-2xl font-bold leading-snug tracking-tight text-slate-100 sm:text-3xl">
              Prevent service failures before citizens have to complain.
            </h1>
            <p className="mt-3 text-xs leading-relaxed text-slate-400 sm:text-sm">
              Sign in with a preset government persona or create a custom demo account to explore root-cause graphs,
              cascading digital twins, counterfactual simulations, and DiD outcome audits.
            </p>

            <ul className="mt-6 space-y-2.5 text-xs text-slate-300">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-tealpulse-400" />
                <span>5-Role RBAC (Collector, Officer, Engineer, Analyst, Auditor)</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-tealpulse-400" />
                <span>Hindi &amp; English PII auto-redaction + immutable audit trail</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-tealpulse-400" />
                <span>Zero-leakage forecasting &amp; 8-Agent AI Investigation Room</span>
              </li>
            </ul>
          </div>

          <div className="mt-6 rounded-xl border border-slate-800/80 bg-navy-950/80 p-3 text-[11px] text-slate-400">
            <ShieldCheck className="mb-1 inline h-3.5 w-3.5 text-tealpulse-400" />{" "}
            <strong className="text-slate-200">Synthetic Demo Mode:</strong> All district records and simulations are
            labelled <code className="text-tealpulse-400">SYNTHETIC_DEMO</code>.
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800/80 bg-navy-900/95 p-6 shadow-2xl sm:p-8 lg:col-span-7">
          {/* Animated Tab Toggle */}
          <div className="mb-6 grid grid-cols-2 rounded-2xl border border-slate-800 bg-navy-950 p-1">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError("");
              }}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold transition-all duration-200 ${
                mode === "signin"
                  ? "bg-tealpulse-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <LogIn className="h-3.5 w-3.5" /> Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError("");
              }}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold transition-all duration-200 ${
                mode === "signup"
                  ? "bg-tealpulse-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" /> Demo Sign Up
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300 animate-tab-enter">
              {error}
            </div>
          )}

          {mode === "signin" ? (
            <div key="signin" className="space-y-5 animate-tab-enter">
              <form onSubmit={handleSignIn} className="space-y-3.5">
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
                        className="h-10 w-full rounded-xl border border-slate-700 bg-navy-950 pl-9 pr-3 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400"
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
                        className="h-10 w-full rounded-xl border border-slate-700 bg-navy-950 pl-9 pr-3 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400"
                      />
                    </div>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-tealpulse-600 text-xs font-semibold text-white transition hover:bg-tealpulse-500 disabled:opacity-50"
                >
                  <span>{loading ? "Authenticating..." : "Enter Workspace"}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </form>

              <div>
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  1-Click Demo Role Access (Password: demo123)
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {RBAC_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.username}
                      type="button"
                      disabled={loading}
                      onClick={() => quickRoleSignIn(acc.username)}
                      className="group flex flex-col items-start rounded-xl border border-slate-800 bg-navy-950/90 p-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-tealpulse-500/40"
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="text-xs font-semibold text-slate-100 group-hover:text-tealpulse-300">
                          {acc.label}
                        </span>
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
            <form key="signup" onSubmit={handleSignUp} className="space-y-3.5 animate-tab-enter">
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
                    className="h-10 w-full rounded-xl border border-slate-700 bg-navy-950 px-3 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400"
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
                    placeholder="e.g., priya_officer"
                    value={signupUser}
                    onChange={(e) => setSignupUser(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-700 bg-navy-950 px-3 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="su-role" className="mb-1 block text-xs font-medium text-slate-300">
                    RBAC Role
                  </label>
                  <select
                    id="su-role"
                    value={signupRole}
                    onChange={(e) => setSignupRole(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-700 bg-navy-950 px-3 text-xs text-slate-100"
                  >
                    <option value="collector">District Collector</option>
                    <option value="dept_officer">Department Officer</option>
                    <option value="field_engineer">Field Engineer</option>
                    <option value="analyst">Policy Analyst</option>
                    <option value="auditor">Governance Auditor</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="su-dept" className="mb-1 block text-xs font-medium text-slate-300">
                    Department
                  </label>
                  <select
                    id="su-dept"
                    value={signupDept}
                    onChange={(e) => setSignupDept(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-700 bg-navy-950 px-3 text-xs text-slate-100"
                  >
                    <option value="PHE">PHE (Water)</option>
                    <option value="ENERGY">MP Power</option>
                    <option value="HEALTH">Public Health</option>
                    <option value="FOOD">Food &amp; PDS</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="su-dist" className="mb-1 block text-xs font-medium text-slate-300">
                    District
                  </label>
                  <select
                    id="su-dist"
                    value={signupDist}
                    onChange={(e) => setSignupDist(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-700 bg-navy-950 px-3 text-xs text-slate-100"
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
                  Demo Password (min 6 chars)
                </label>
                <input
                  id="su-pass"
                  type="password"
                  required
                  minLength={6}
                  value={signupPass}
                  onChange={(e) => setSignupPass(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-700 bg-navy-950 px-3 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-tealpulse-600 text-xs font-semibold text-white transition hover:bg-tealpulse-500 disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>{loading ? "Creating Demo Account..." : "Create Demo Account & Enter Workspace"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
