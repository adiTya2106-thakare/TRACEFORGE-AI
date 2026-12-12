import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import * as apiClient from "../api/client";
import { InvestigationsPage } from "../pages/InvestigationsPage";
import { TracesPage } from "../pages/TracesPage";
import { ReplayLabPage } from "../pages/ReplayLabPage";
import { ReportsPage } from "../pages/ReportsPage";
import { TimelineExplorerPage } from "../pages/TimelineExplorerPage";

vi.mock("../api/client");

const MOCK_INCIDENTS = [
  {
    incident_id: "inc_01",
    trace_id: "trc_delta_phantom01",
    title: "Phantom Double-Execution on BTC-PERP",
    category: "DUPLICATE_EXECUTION",
    severity: "CRITICAL" as const,
    status: "INVESTIGATED",
    bot_id: "bot_delta_btc_01",
    instrument: "BTC-PERP",
    summary: "Double execution observed.",
    is_featured: true,
    detected_at: "2026-12-12T04:00:00Z",
    investigation: {
      investigation_id: "inv_01",
      trace_id: "trc_delta_phantom01",
      incident_id: "inc_01",
      fault_domain: "DUPLICATE_EXECUTION",
      investigation_mode: "DETERMINISTIC_RULES_ONLY",
      what_happened: "Two orders placed from retry webhook.",
      expected_behavior: "Single BUY 2 BTC-PERP.",
      actual_behavior: "Two fills totalling 4 BTC-PERP.",
      deviation_point: "evt_ph_10",
      deviation_event_id: "evt_ph_10",
      likely_root_cause: "Missing idempotency deduplication.",
      evidence_items: [
        {
          label: "OBSERVED FACT" as const,
          title: "Matching SHA-256 Digest",
          detail: "Two webhooks shared identical payload hash.",
          event_id: "evt_ph_10",
          timestamp: "2026-12-12T04:00:03Z",
          payload_hash: "abc123",
        },
      ],
      supporting_event_ids: ["evt_ph_03", "evt_ph_10"],
      alternative_explanations: ["Separate alerts ruled out by identical signal_id."],
      missing_evidence: [],
      evidence_strength: "STRONG_CORROBORATED",
      evidence_strength_criteria: ["Matching SHA-256 digest", "Two distinct orders"],
      confidence_score: 0.96,
      confidence_label: "STRONG",
      confidence_justification: "Strong Corroborated Evidence.",
      ai_explanation: "Deterministic rule synthesis.",
      recommended_action: "Enable 30s idempotency window.",
      human_review_required: true,
      human_review_status: "PENDING_REVIEW" as const,
      data_limitations: ["Simulated telemetry."],
      created_at: "2026-12-12T04:00:05Z",
    },
  },
  {
    incident_id: "inc_02",
    trace_id: "trc_delta_authfail02",
    title: "API Authentication Failure on ETH-PERP",
    category: "AUTH",
    severity: "HIGH" as const,
    status: "INVESTIGATED",
    bot_id: "bot_delta_eth_02",
    instrument: "ETH-PERP",
    summary: "Expired HMAC timestamp.",
    is_featured: false,
    detected_at: "2026-12-12T03:00:00Z",
    investigation: {
      investigation_id: "inv_02",
      trace_id: "trc_delta_authfail02",
      incident_id: "inc_02",
      fault_domain: "AUTH",
      investigation_mode: "DETERMINISTIC_RULES_ONLY",
      what_happened: "Halted at AUTH_CHECK.",
      expected_behavior: "SELL 5 ETH-PERP.",
      actual_behavior: "0 orders submitted.",
      deviation_point: "evt_au_04",
      deviation_event_id: "evt_au_04",
      likely_root_cause: "Expired HMAC timestamp skew.",
      evidence_items: [],
      supporting_event_ids: ["evt_au_04"],
      alternative_explanations: [],
      missing_evidence: [],
      evidence_strength: "STRONG_CORROBORATED",
      evidence_strength_criteria: ["Explicit AUTH_CHECK failure"],
      confidence_score: 0.94,
      confidence_label: "STRONG",
      confidence_justification: "Explicit AUTH_CHECK error.",
      ai_explanation: "Auth rejected due to clock drift.",
      recommended_action: "Check NTP sync.",
      human_review_required: true,
      human_review_status: "PENDING_REVIEW" as const,
      data_limitations: ["Secrets redacted."],
      created_at: "2026-12-12T03:00:05Z",
    },
  },
];

describe("TRACEFORGE AI Frontend Components", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("updates investigation details immediately when clicking a different incident card", async () => {
    vi.mocked(apiClient.fetchIncidents).mockResolvedValue(MOCK_INCIDENTS);

    render(
      <MemoryRouter initialEntries={["/investigations"]}>
        <Routes>
          <Route path="/investigations" element={<InvestigationsPage />} />
          <Route path="/investigations/:traceId" element={<InvestigationsPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Two orders placed from retry webhook.")).toBeInTheDocument();
    });

    const secondCard = screen.getByTestId("incident-card-trc_delta_authfail02");
    fireEvent.click(secondCard);

    await waitFor(() => {
      expect(screen.getByText("Halted at AUTH_CHECK.")).toBeInTheDocument();
      expect(screen.getByText("Expired HMAC timestamp skew.")).toBeInTheDocument();
    });
  });

  it("renders traces table with search and filters", async () => {
    vi.mocked(apiClient.fetchTraces).mockResolvedValue({
      items: [
        {
          trace_id: "trc_delta_phantom01",
          bot_id: "bot_delta_btc_01",
          instrument: "BTC-PERP",
          strategy_name: "TV_Breakout_Alpha_v4",
          expected_side: "BUY",
          expected_qty: 2,
          observed_qty: 4,
          expected_order_count: 1,
          observed_order_count: 2,
          execution_result: "DOUBLE_EXECUTED",
          status: "OPEN_INCIDENT",
          is_simulated: true,
          scenario_key: "phantom_double_execution",
          started_at: "2026-12-12T03:33:00Z",
          completed_at: "2026-12-12T03:33:04Z",
          event_count: 14,
          incident_count: 1,
          latest_event_type: "ORDER_FILLED",
        },
      ],
      total: 1,
      page: 1,
      page_size: 10,
      total_pages: 1,
    });

    render(
      <MemoryRouter initialEntries={["/traces"]}>
        <Routes>
          <Route path="/traces" element={<TracesPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("trc_delta_phantom01")).toBeInTheDocument();
      expect(screen.getAllByText("BTC-PERP").length).toBeGreaterThanOrEqual(2);
      expect(screen.getByText("DOUBLE EXECUTED")).toBeInTheDocument();
    });

    // Test search input + filter trigger
    fireEvent.change(screen.getByPlaceholderText("Filter trace ID, instrument, bot..."), {
      target: { value: "phantom" },
    });
    expect(screen.getByDisplayValue("phantom")).toBeInTheDocument();
  });

  it("renders TimelineExplorer branching diagram and error state on API failure", async () => {
    vi.mocked(apiClient.fetchTraces).mockResolvedValue({
      items: [
        {
          trace_id: "trc_delta_phantom01",
          bot_id: "bot_delta_btc_01",
          instrument: "BTC-PERP",
          strategy_name: "TV",
          expected_side: "BUY",
          expected_qty: 2,
          observed_qty: 4,
          expected_order_count: 1,
          observed_order_count: 2,
          execution_result: "DOUBLE_EXECUTED",
          status: "OPEN_INCIDENT",
          is_simulated: true,
          scenario_key: "phantom_double_execution",
          started_at: "2026-12-12T03:33:00Z",
          completed_at: null,
          event_count: 2,
          incident_count: 1,
          latest_event_type: "WEBHOOK_RECEIVED",
        },
      ],
      total: 1,
      page: 1,
      page_size: 50,
      total_pages: 1,
    });
    vi.mocked(apiClient.fetchTraceTimeline).mockResolvedValue({
      trace_id: "trc_delta_phantom01",
      instrument: "BTC-PERP",
      bot_id: "bot_delta_btc_01",
      execution_result: "DOUBLE_EXECUTED",
      total_events: 2,
      total_duration_ms: 3240,
      has_branching: true,
      branches: ["main", "retry-branch-1"],
      first_deviation_event_id: "evt_ph_10",
      warnings: [],
      events: [
        {
          event_id: "evt_ph_03",
          event_type: "WEBHOOK_RECEIVED",
          sequence_index: 1,
          branch_id: "main",
          source: "WebhookGateway",
          status: "SUCCESS",
          event_timestamp: "2026-12-12T03:33:00Z",
          utc_display: "2026-12-12 03:33:00.000 UTC",
          timestamp_precision: "millisecond",
          is_simulated_timestamp: true,
          elapsed_from_prev_ms: 0,
          elapsed_from_start_ms: 0,
          order_id: null,
          payload_hash: "hash_a",
          sanitized_payload: { side: "BUY" },
          correlation_info: {},
          related_event_ids: [],
          evidence_summary: "Webhook #1",
          is_deviation_point: false,
          deviation_reason: null,
        },
        {
          event_id: "evt_ph_10",
          event_type: "WEBHOOK_RECEIVED",
          sequence_index: 2,
          branch_id: "retry-branch-1",
          source: "WebhookGateway",
          status: "DUPLICATE",
          event_timestamp: "2026-12-12T03:33:03Z",
          utc_display: "2026-12-12 03:33:03.240 UTC",
          timestamp_precision: "millisecond",
          is_simulated_timestamp: true,
          elapsed_from_prev_ms: 3240,
          elapsed_from_start_ms: 3240,
          order_id: null,
          payload_hash: "hash_a",
          sanitized_payload: { side: "BUY" },
          correlation_info: {},
          related_event_ids: ["evt_ph_03"],
          evidence_summary: "Duplicate webhook #2",
          is_deviation_point: true,
          deviation_reason: "Duplicate SHA-256 digest",
        },
      ],
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={["/timeline/trc_delta_phantom01"]}>
        <Routes>
          <Route path="/timeline/:traceId" element={<TimelineExplorerPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/2 Branching Paths/i)).toBeInTheDocument();
      expect(screen.getByText("DEVIATION POINT")).toBeInTheDocument();
    });
    unmount();

    // Error handling check
    vi.mocked(apiClient.fetchIncidents).mockRejectedValue(new Error("Backend unreachable"));
    render(
      <MemoryRouter initialEntries={["/investigations"]}>
        <Routes>
          <Route path="/investigations" element={<InvestigationsPage />} />
        </Routes>
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByText("Unable to Load Data")).toBeInTheDocument();
      expect(screen.getByText("Backend unreachable")).toBeInTheDocument();
    });
  });

  it("supports Replay controls and Step +1 progression", async () => {
    vi.mocked(apiClient.fetchTraces).mockResolvedValue({
      items: [
        {
          trace_id: "trc_delta_phantom01",
          bot_id: "bot_delta_btc_01",
          instrument: "BTC-PERP",
          strategy_name: "TV",
          expected_side: "BUY",
          expected_qty: 2,
          observed_qty: 4,
          expected_order_count: 1,
          observed_order_count: 2,
          execution_result: "DOUBLE_EXECUTED",
          status: "OPEN_INCIDENT",
          is_simulated: true,
          scenario_key: "phantom_double_execution",
          started_at: "2026-12-12T03:33:00Z",
          completed_at: null,
          event_count: 2,
          incident_count: 1,
          latest_event_type: "WEBHOOK_RECEIVED",
        },
      ],
      total: 1,
      page: 1,
      page_size: 50,
      total_pages: 1,
    });
    vi.mocked(apiClient.fetchReplay).mockResolvedValue({
      session_id: "rpl_01",
      trace_id: "trc_delta_phantom01",
      instrument: "BTC-PERP",
      bot_id: "bot_delta_btc_01",
      execution_result: "DOUBLE_EXECUTED",
      counterfactual_title: "Counterfactual: 30s Idempotency Policy Enabled",
      counterfactual_description: "Suppresses retry.",
      original_events: [
        {
          step: 1,
          event_id: "evt_1",
          event_type: "SIGNAL_RECEIVED",
          source: "TradingView",
          status: "SUCCESS",
          order_id: null,
          timestamp: "2026-12-12T03:33:00Z",
          is_simulated_timestamp: true,
          payload_hash: "hash1",
          sanitized_payload: {},
          evidence_summary: "Signal 1",
          record_category: "OBSERVED",
        },
        {
          step: 2,
          event_id: "evt_2",
          event_type: "WEBHOOK_RECEIVED",
          source: "WebhookGateway",
          status: "DUPLICATE",
          order_id: null,
          timestamp: "2026-12-12T03:33:03Z",
          is_simulated_timestamp: true,
          payload_hash: "hash1",
          sanitized_payload: {},
          evidence_summary: "Retry webhook",
          record_category: "OBSERVED",
        },
      ],
      counterfactual_events: [
        {
          step: 1,
          event_id: "evt_1",
          event_type: "SIGNAL_RECEIVED",
          source: "TradingView",
          status: "SUCCESS",
          order_id: null,
          timestamp: "2026-12-12T03:33:00Z",
          is_simulated_timestamp: true,
          payload_hash: "hash1",
          sanitized_payload: {},
          evidence_summary: "Signal 1",
          record_category: "SIMULATED COUNTERFACTUAL",
        },
      ],
      simulated_orderbook: {
        is_simulated: true,
        label: "SIMULATED L2",
        instrument: "BTC-PERP",
        reference_mid_price: 94250,
        spread: 10,
        liquidity_regime: "NORMAL_SYNTHETIC_DEPTH",
        bids: [{ price: 94245, size: 3.0, cumulative: 3.0 }],
        asks: [{ price: 94255, size: 3.0, cumulative: 3.0 }],
      },
      outcome_comparison: {
        expected_qty: 2,
        observed_qty: 4,
        counterfactual_qty: 2,
        expected_orders: 1,
        observed_orders: 2,
        counterfactual_orders: 1,
        prevented_excess_exposure: 2,
      },
      assumptions: ["Deterministic"],
      limitations: ["Simulated"],
      disclaimer: "Simulated comparison.",
    });

    render(
      <MemoryRouter initialEntries={["/replay"]}>
        <Routes>
          <Route path="/replay" element={<ReplayLabPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Step 1 / 2")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Step +1"));
    expect(screen.getByText("Step 2 / 2")).toBeInTheDocument();
    expect(screen.getByText("Retry webhook")).toBeInTheDocument();
  });

  it("renders report PDF and JSON download links", async () => {
    vi.mocked(apiClient.fetchReports).mockResolvedValue([
      {
        report_id: "rpt_01",
        trace_id: "trc_delta_phantom01",
        incident_id: "inc_01",
        investigation_id: "inv_01",
        title: "TRACEFORGE AI Incident Report — Phantom Double-Execution",
        incident_category: "DUPLICATE_EXECUTION",
        instrument: "BTC-PERP",
        bot_id: "bot_delta_btc_01",
        human_review_status: "PENDING_REVIEW",
        generated_at: "2026-12-12T04:00:00Z",
      },
    ]);
    vi.mocked(apiClient.fetchReportDetail).mockResolvedValue({
      report_id: "rpt_01",
      trace_id: "trc_delta_phantom01",
      incident_id: "inc_01",
      investigation_id: "inv_01",
      title: "TRACEFORGE AI Incident Report — Phantom Double-Execution",
      incident_category: "DUPLICATE_EXECUTION",
      instrument: "BTC-PERP",
      bot_id: "bot_delta_btc_01",
      human_review_status: "PENDING_REVIEW",
      generated_at: "2026-12-12T04:00:00Z",
      report_payload: {
        investigation_mode: "DETERMINISTIC_RULES_ONLY",
        severity: "CRITICAL",
        incident_summary: "Summary text.",
        expected_execution: "2 BTC",
        actual_execution: "4 BTC",
        chronological_event_table: [],
        supporting_evidence: [],
        root_cause_findings: { deviation_point: "evt_ph_10", likely_root_cause: "Retry" },
        confidence_explanation: { evidence_strength: "STRONG_CORROBORATED", justification: "Strong" },
        recommended_diagnostic_action: "Enable idempotency",
      },
    });

    render(
      <MemoryRouter initialEntries={["/reports"]}>
        <Routes>
          <Route path="/reports" element={<ReportsPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      const pdfLink = screen.getByText("Download PDF").closest("a");
      expect(pdfLink).toHaveAttribute("href", "/api/reports/trc_delta_phantom01/export?format=pdf");
      const jsonLink = screen.getByText("Download JSON").closest("a");
      expect(jsonLink).toHaveAttribute("href", "/api/reports/trc_delta_phantom01/export?format=json");
    });
  });
});
