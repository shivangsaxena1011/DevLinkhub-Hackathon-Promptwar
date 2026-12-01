"use client";

import React, { useRef } from "react";
import { X } from "lucide-react";
import { SECTIONS, type SectionKey, type SubTabKey } from "@/lib/constants";
import { useDialogFocusTrap } from "@/lib/useDialogFocusTrap";

interface SidebarNavProps {
  section: SectionKey;
  onNavigate: (sec: SectionKey, sub?: SubTabKey) => void;
  mobileMenuOpen: boolean;
  onCloseMobile: () => void;
}

export default function SidebarNav({
  section,
  onNavigate,
  mobileMenuOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const drawerRef = useRef<HTMLElement | null>(null);
  useDialogFocusTrap(mobileMenuOpen, drawerRef, onCloseMobile);

  const renderSidebar = (onClose?: () => void) => (
    <div className="flex h-full flex-col">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo-icon.png"
            alt="CIVIC PULSE"
            className="h-8 w-8 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
          />
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-100">CIVIC PULSE</div>
            <div className="text-[11px] text-slate-400">Civic Operations</div>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-navy-800"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav aria-label="Primary navigation" className="flex-1 space-y-1">
        {SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const active = section === sec.key;
          return (
            <button
              key={sec.key}
              type="button"
              onClick={() => onNavigate(sec.key)}
              aria-current={active ? "page" : undefined}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealpulse-400 ${
                active ? "bg-[#1E3A5F] text-white" : "text-slate-300 hover:bg-navy-800"
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? "text-tealpulse-300" : "text-slate-400"}`} />
              <span>{sec.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="mt-4 border-t border-slate-200 pt-3 text-[11px] text-slate-400 dark:border-slate-800">
        <div>Synthetic Demo · MP</div>
        <div className="mt-0.5">Not connected to live govt systems.</div>
      </div>
    </div>
  );

  return (
    <>
      <aside
        aria-label="Sidebar"
        className="hidden w-60 shrink-0 border-r border-slate-200 bg-navy-900 p-4 dark:border-slate-800 md:block"
      >
        {renderSidebar()}
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onCloseMobile} />
          <aside ref={drawerRef} className="relative z-10 w-64 max-w-[85vw] border-r border-slate-200 bg-navy-900 p-4 dark:border-slate-800">
            {renderSidebar(onCloseMobile)}
          </aside>
        </div>
      )}
    </>
  );
}
