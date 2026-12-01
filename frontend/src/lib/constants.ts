import type React from "react";
import { LayoutDashboard, GitBranch, TrendingUp, ClipboardCheck, ShieldCheck } from "lucide-react";

export type SectionKey = "overview" | "root_cause" | "forecast" | "interventions" | "governance";

export type SubTabKey =
  | "command"
  | "rc_graph"
  | "infra_map"
  | "historical_replay"
  | "complaint_debt"
  | "what_if"
  | "resources"
  | "ledger"
  | "investigator"
  | "alerts_voice"
  | "privacy_audit";

export const SECTIONS: {
  key: SectionKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  subTabs: { key: SubTabKey; label: string }[];
}[] = [
  {
    key: "overview",
    label: "Overview",
    icon: LayoutDashboard,
    subTabs: [{ key: "command", label: "Control Room" }],
  },
  {
    key: "root_cause",
    label: "Root Cause & Infrastructure",
    icon: GitBranch,
    subTabs: [
      { key: "rc_graph", label: "Root-Cause Graph" },
      { key: "infra_map", label: "Infrastructure Map & Domino" },
      { key: "historical_replay", label: "Historical Replay" },
    ],
  },
  {
    key: "forecast",
    label: "Forecast & Simulation",
    icon: TrendingUp,
    subTabs: [
      { key: "complaint_debt", label: "Complaint Debt" },
      { key: "what_if", label: "What-If Lab" },
      { key: "resources", label: "Resources & Policy" },
    ],
  },
  {
    key: "interventions",
    label: "Interventions",
    icon: ClipboardCheck,
    subTabs: [
      { key: "ledger", label: "Impact Ledger" },
      { key: "investigator", label: "Case Investigator" },
      { key: "alerts_voice", label: "Alerts & Jan-Signal" },
    ],
  },
  {
    key: "governance",
    label: "Governance",
    icon: ShieldCheck,
    subTabs: [{ key: "privacy_audit", label: "Privacy, CSV & Audit" }],
  },
];

export const DISTRICT_BLOCKS: Record<string, { code: string; label: string }[]> = {
  ALL: [
    { code: "BPL-KLR", label: "Kolar Road (BPL-KLR)" },
    { code: "BPL-ARE", label: "Arera Colony (Control)" },
    { code: "IND-RAU", label: "Rau (IND-RAU)" },
    { code: "GWL-MOR", label: "Morar (GWL-MOR)" },
    { code: "JBP-RNJ", label: "Ranjhi (JBP-RNJ)" },
  ],
  BPL: [
    { code: "BPL-KLR", label: "Kolar Road (BPL-KLR)" },
    { code: "BPL-ARE", label: "Arera Colony (Control)" },
  ],
  IND: [{ code: "IND-RAU", label: "Rau (IND-RAU)" }],
  GWL: [{ code: "GWL-MOR", label: "Morar (GWL-MOR)" }],
  JBP: [{ code: "JBP-RNJ", label: "Ranjhi (JBP-RNJ)" }],
};

export const WALKTHROUGH_STEPS: { section: SectionKey; subTab: SubTabKey; title: string; tip: string }[] = [
  {
    section: "overview",
    subTab: "command",
    title: "1. Grievance Received & Hotspot Flagged",
    tip: "Kolar Road (BPL-KLR) is flagged CRITICAL while matched control area Arera Colony stays STABLE.",
  },
  {
    section: "root_cause",
    subTab: "infra_map",
    title: "2. Infrastructure Failure Detected",
    tip: "Inspect Booster Pump #4 and 33kV Feeder #7 on the map, plus cross-department Domino dependencies.",
  },
  {
    section: "root_cause",
    subTab: "rc_graph",
    title: "3. Root Cause Investigated",
    tip: "Pump downtime (r>0.70) and power outages correlate strongly; staff shortage (r<0.25) is separated as a distractor.",
  },
  {
    section: "forecast",
    subTab: "what_if",
    title: "4. Intervention Simulated",
    tip: "Compare Pump Repair vs. Combined Package side by side with P10-P90 uncertainty and assumptions.",
  },
  {
    section: "interventions",
    subTab: "ledger",
    title: "5. Impact Measured",
    tip: "Approve as District Collector and evaluate Difference-in-Differences outcomes against the control block.",
  },
];
