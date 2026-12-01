import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { apiFetch, setUnauthorizedHandler } from "@/lib/api";
import { SECTIONS, DISTRICT_BLOCKS } from "@/lib/constants";
import AuthGate from "@/components/AuthGate";
import CommandDashboard from "@/components/CommandDashboard";
import type { CommandOverview } from "@/types";

vi.mock("next/dynamic", () => ({
  default: () => function MockDynamicMap() {
    return <div data-testid="mock-leaflet-map">Map Loaded</div>;
  },
}));

describe("CIVIC PULSE Frontend Unit Tests", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setUnauthorizedHandler(null);
    if (typeof globalThis.ResizeObserver === "undefined") {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
  });

  it("apiFetch sends Bearer token and invokes unauthorizedHandler on 401", async () => {
    const onUnauth = vi.fn();
    setUnauthorizedHandler(onUnauth);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      json: async () => ({ detail: "Token expired" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiFetch("/command/overview", {}, "fake-jwt-token")).rejects.toThrow("Token expired");
    expect(onUnauth).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/command/overview"),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer fake-jwt-token",
        }),
      })
    );
  });

  it("apiFetch formats FastAPI 422 validation arrays without returning [object Object]", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      statusText: "Unprocessable Entity",
      json: async () => ({
        detail: [{ loc: ["body", "transcript_text"], msg: "String should have at least 5 characters" }],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiFetch("/jan-signal/voice", { method: "POST" })).rejects.toThrow(
      "transcript_text: String should have at least 5 characters"
    );
  });

  it("navigation constants preserve all 5 sections and 11 sub-tabs", () => {
    expect(SECTIONS).toHaveLength(5);
    const allSubTabs = SECTIONS.flatMap((s) => s.subTabs.map((st) => st.key));
    expect(allSubTabs).toHaveLength(11);
    expect(new Set(allSubTabs).size).toBe(11);
    expect(DISTRICT_BLOCKS.BPL.some((b) => b.code === "BPL-KLR")).toBe(true);
  });

  it("AuthGate supports read-only Explore Demo and switches to Demo Sign Up without hardcoded password", () => {
    const onAuth = vi.fn();
    const onExplore = vi.fn();
    render(<AuthGate onAuthenticated={onAuth} onExploreDemo={onExplore} sessionMessage={null} />);

    const passInput = screen.getByLabelText("Password") as HTMLInputElement;
    expect(passInput.value).toBe("");

    fireEvent.click(screen.getByRole("button", { name: /Explore Demo \(Read-Only\)/i }));
    expect(onExplore).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Demo Sign Up/i }));
    expect(screen.getByLabelText("Full Name")).toBeTruthy();
  });

  it("CommandDashboard renders KPI metrics and hotspot table cleanly", () => {
    const mockOverview: CommandOverview = {
      provenance_notice: "Synthetic demo dataset",
      districts: [{ district_code: "BPL", district_name: "Bhopal" }],
      departments: [{ code: "PHE", name: "Public Health Engineering" }],
      kpis: {
        total_grievances: 124,
        repeat_rate_pct: 22.4,
        sla_violation_rate_pct: 14.5,
        pii_redacted_tokens: 48,
        operational_signals: 19,
        total_outage_hours: 34.2,
        pending_hypotheses: 2,
        interventions_by_status: { approved: 1, proposed: 2 },
      },
      hotspots: [
        {
          district_code: "BPL",
          district_name: "Bhopal",
          block_code: "BPL-KLR",
          block_name: "Kolar Road",
          ward_cluster: "Ward 80-83",
          population_est: 95000,
          centroid_lat: 23.17,
          centroid_lon: 77.42,
          is_control_area: 0,
          grievance_count: 68,
          repeat_count: 20,
          sla_violations: 18,
          signal_count: 11,
          avg_signal_severity: 0.78,
          risk_score: 84,
          risk_tier: "CRITICAL",
        },
      ],
      departmental_reliability: [
        {
          code: "PHE",
          name: "PHE (Water)",
          service_domain: "Water Supply",
          sla_target_days: 3,
          grievances: 68,
          sla_violations: 18,
          repeats: 20,
          operational_alerts: 11,
          reliability_index: 62,
        },
      ],
      historical_trends: [{ date: "2026-11-28", grievances: 12, sla_violations: 4, signals: 2 }],
    };

    const onSelect = vi.fn();
    const onInfra = vi.fn();
    render(
      <CommandDashboard
        overview={mockOverview}
        twinData={{
          assets: [
            {
              id: "A1",
              asset_code: "PUMP-04",
              name: "Booster Pump #4",
              asset_type: "pump",
              block_code: "BPL-KLR",
              department_code: "PHE",
              lat: 23.17,
              lon: 77.42,
              status: "CRITICAL",
              health_score: 0.32,
              capacity_utilization: 0.94,
              depends_on_asset_ids: [],
            },
          ],
          dependency_edges: [],
        }}
        onSelectHotspot={onSelect}
        onOpenInfrastructure={onInfra}
      />
    );

    expect(screen.getByText("124")).toBeTruthy();
    expect(screen.getByText("14.5%")).toBeTruthy();
    expect(screen.getAllByText(/Kolar Road/i).length).toBeGreaterThan(0);
    expect(screen.getByTestId("mock-leaflet-map")).toBeTruthy();
  });
});
