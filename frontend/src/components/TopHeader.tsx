"use client";

import React, { useEffect, useRef } from "react";
import { Bell, ChevronRight, Compass, LogOut, Menu, Moon, Sun, UserCheck } from "lucide-react";
import type { NotificationItem, UserSession } from "@/types";

interface TopHeaderProps {
  sectionLabel: string;
  user: UserSession | null;
  notifications: NotificationItem[];
  alertsOpen: boolean;
  setAlertsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onOpenMobileMenu: () => void;
  onStartWalkthrough: () => void;
  onOpenLogin: () => void;
  onSignOut: () => void;
  onInvestigateAlert: (blockCode?: string) => void;
  onManageAllAlerts: () => void;
}

export default function TopHeader({
  sectionLabel,
  user,
  notifications,
  alertsOpen,
  setAlertsOpen,
  theme,
  onToggleTheme,
  onOpenMobileMenu,
  onStartWalkthrough,
  onOpenLogin,
  onSignOut,
  onInvestigateAlert,
  onManageAllAlerts,
}: TopHeaderProps) {
  const alertsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!alertsOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAlertsOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKey);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [alertsOpen, setAlertsOpen]);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-navy-900 px-4 py-2.5 dark:border-slate-800 sm:px-6">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-navy-950 text-slate-300 dark:border-slate-700 md:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>
          <h1 className="text-sm font-semibold text-slate-100 sm:text-base">{sectionLabel}</h1>
          <span className="badge-synthetic">{user ? "Synthetic Demo" : "Synthetic Demo · Read-Only"}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onStartWalkthrough}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-navy-950 px-2.5 text-xs font-medium text-slate-200 hover:border-tealpulse-500 dark:border-slate-700"
          >
            <Compass className="h-3.5 w-3.5 text-tealpulse-400" />
            <span className="hidden sm:inline">Guided Walkthrough</span>
            <span className="sm:hidden">Tour</span>
          </button>

          <div ref={alertsRef} className="relative">
            <button
              type="button"
              onClick={() => setAlertsOpen((prev) => !prev)}
              aria-expanded={alertsOpen}
              aria-haspopup="true"
              aria-label="Open active alerts"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-navy-950 px-2.5 text-xs font-medium text-slate-200 hover:border-tealpulse-500 dark:border-slate-700"
            >
              <Bell className="h-3.5 w-3.5 text-amber-500" />
              <span className="metric-num">{notifications.length}</span>
            </button>
            {alertsOpen && (
              <div
                role="region"
                aria-label="Active early warnings"
                className="absolute right-0 z-50 mt-2 w-80 max-w-[90vw] rounded-lg border border-slate-200 bg-navy-900 p-3 shadow-lg dark:border-slate-700"
              >
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-100">
                  <span>Active Early Warnings ({notifications.length})</span>
                  <button
                    type="button"
                    onClick={onManageAllAlerts}
                    className="text-tealpulse-400 hover:underline"
                  >
                    Manage All
                  </button>
                </div>
                <div className="max-h-64 space-y-2 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="py-3 text-center text-xs text-slate-400">No active alerts.</div>
                  ) : (
                    notifications.map((n, idx) => (
                      <div
                        key={n.id || idx}
                        className="rounded-md border border-slate-200 bg-navy-950 p-2.5 text-xs dark:border-slate-800"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-rose-600 dark:text-rose-400">{n.severity || "ALERT"}</span>
                          <span className="font-mono text-[10px] text-slate-400">{n.block_code}</span>
                        </div>
                        <div className="mt-1 font-medium text-slate-100">{n.title}</div>
                        <button
                          type="button"
                          onClick={() => onInvestigateAlert(n.block_code)}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-tealpulse-400 hover:underline"
                        >
                          Investigate <ChevronRight className="h-3 w-3" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-navy-950 text-slate-200 dark:border-slate-700"
          >
            {theme === "dark" ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-slate-600" />}
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-navy-950 px-2.5 text-xs font-medium text-slate-200 hover:border-tealpulse-500 dark:border-slate-700"
            >
              <UserCheck className="h-3.5 w-3.5 text-tealpulse-400" />
              <span>{user ? `${user.role}` : "Sign In"}</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              title="Sign out / Return to entry screen"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-navy-950 text-slate-400 hover:text-rose-500 dark:border-slate-700"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
