import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import * as apiClient from "../api/client";
import { TraceProvider } from "../context/TraceContext";
import { LandingPage } from "../pages/LandingPage";
import { TracesPage } from "../pages/TracesPage";
import { InvestigationsListPage } from "../pages/InvestigationsListPage";
import { InvestigationDetailPage } from "../pages/InvestigationDetailPage";
import { TimelineExplorerPage } from "../pages/TimelineExplorerPage";
import { ReplayLabPage } from "../pages/ReplayLabPage";
import { ScenarioLabPage } from "../pages/ScenarioLabPage";
import { ReportsPage } from "../pages/ReportsPage";
import { MarketsPage } from "../pages/MarketsPage";
import { IntegrationsPage } from "../pages/IntegrationsPage";
import { SignalGuardPage } from "../pages/SignalGuardPage";

vi.mock("../api/client");

globalThis.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const MOCK_HEALTH = {
  status: "healthy",
  app_name: "TRACEFORGE AI",
  version: "2.1.0",
  tagline: "Every trade has a story. Trace it.",
  database_connected: true,
  stored_traces: 8,
  demo_mode: true,
  gemini_configured: true,
  gemini_model: "gemini-3.5-flash-lite",
  ai_status: "gemini_ready" as const,
  websocket_clients: 1,
  websocket_endpoint: "/ws/events",
  delta_ws_state: "live",
  delta_ws_connected: true,
  safety_policy: {
    read_only_mode: true,
    can_place_real_orders: false,
    can_modify_positions: false,
    can_cancel_orders: false,
    can_access_real_exchange: false,
    can_auto_modify_bot_config: false,
    requires_human_approval_for_changes: true,
  },
};

const MOCK_DASHBOARD = {
  metrics: {
    total_execution_traces: 8,
    total_incidents: 7,
    open_investigations: 5,
    duplicate_execution_alerts: 2,
    authentication_failures: 1,
    rate_limit_events: 1,
  },
  category_distribution: [{ category: "DUPLICATE_EXECUTION", count: 2 }],
  severity_distribution: [{ severity: "CRITICAL", count: 2 }],
  events_over_time: [],
  incident_trends: [],
  recent_activity: [],
  featured_incident: null,
};

const MOCK_INVESTIGATION = {
  investigation_id: "inv_01",
  trace_id: "trc_delta_phantom01",
  incident_id: "inc_01",
  fault_domain: "DUPLICATE_EXECUTION",
  investigation_mode: "GEMINI_EVIDENCE_GROUNDED",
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
  evidence_strength_criteria: ["Matching SHA-256 digest"],
  confidence_score: 96,
  confidence_label: "STRONG",
  confidence_justification: "Strong Corroborated Evidence.",
  ai_explanation: "Grounded Gemini explanation referencing evt_ph_10.",
  recommended_action: "Enable 30s idempotency window.",
  human_review_required: true,
  human_review_status: "PENDING_REVIEW" as const,
  data_limitations: ["Simulated telemetry."],
  created_at: "2026-12-12T04:00:05Z",
};

const MOCK_INCIDENT = {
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
  investigation: MOCK_INVESTIGATION,
};

const MOCK_TRACE_DETAIL = {
  trace_id: "trc_delta_phantom01",
  bot_id: "bot_delta_btc_01",
  instrument: "BTC-PERP",
  strategy_name: "EMA Breakout",
  expected_side: "BUY",
  expected_qty: 2,
  observed_qty: 4,
  expected_order_count: 1,
  observed_order_count: 2,
  execution_result: "DOUBLE_EXECUTED",
  status: "INVESTIGATED",
  is_simulated: true,
  scenario_key: "phantom_double",
  started_at: "2026-12-12T04:00:00Z",
  completed_at: "2026-12-12T04:00:05Z",
  event_count: 2,
  incident_count: 1,
  latest_event_type: "ORDER_FILLED",
  events: [
    {
      id: 1,
      trace_id: "trc_delta_phantom01",
      event_id: "evt_ph_01",
      event_type: "SIGNAL_RECEIVED",
      sequence_index: 1,
      branch_id: "primary",
      bot_id: "bot_delta_btc_01",
      instrument: "BTC-PERP",
      order_id: null,
      event_timestamp: "2026-12-12T04:00:00Z",
      timestamp_precision: "seconds",
      is_simulated_timestamp: true,
      source: "TradingView",
      payload_hash: "abc123",
      sanitized_payload: { side: "BUY", qty: 2 },
      status: "SUCCESS",
      correlation_info: {},
      related_event_ids: [],
      evidence_summary: "Initial signal received",
    },
    {
      id: 2,
      trace_id: "trc_delta_phantom01",
      event_id: "evt_ph_10",
      event_type: "WEBHOOK_RETRY_RECEIVED",
      sequence_index: 2,
      branch_id: "retry_1",
      bot_id: "bot_delta_btc_01",
      instrument: "BTC-PERP",
      order_id: "ord_sim_2",
      event_timestamp: "2026-12-12T04:00:03Z",
      timestamp_precision: "seconds",
      is_simulated_timestamp: true,
      source: "Webhook Receiver",
      payload_hash: "abc123",
      sanitized_payload: { retry: true, qty: 2 },
      status: "WARNING",
      correlation_info: {},
      related_event_ids: ["evt_ph_01"],
      evidence_summary: "Duplicate webhook retry processed",
    },
  ],
  webhook_deliveries: [],
  simulated_orders: [],
  incidents: [MOCK_INCIDENT],
  latest_investigation: MOCK_INVESTIGATION,
};

const MOCK_REPLAY = {
  session_id: "rep_01",
  trace_id: "trc_delta_phantom01",
  instrument: "BTC-PERP",
  bot_id: "bot_delta_btc_01",
  execution_result: "DOUBLE_EXECUTED",
  counterfactual_title: "With 30s Idempotency Deduplication",
  counterfactual_description: "Duplicate webhook rejected before order creation.",
  original_events: [
    {
      step: 1,
      event_id: "evt_ph_01",
      event_type: "SIGNAL_RECEIVED",
      source: "TradingView",
      status: "SUCCESS",
      order_id: null,
      timestamp: "2026-12-12T04:00:00Z",
      is_simulated_timestamp: true,
      payload_hash: "abc123",
      sanitized_payload: { qty: 2 },
      evidence_summary: "Initial signal BUY 2 BTC-PERP",
      record_category: "HISTORICAL",
    },
    {
      step: 2,
      event_id: "evt_ph_10",
      event_type: "WEBHOOK_RETRY_RECEIVED",
      source: "TradingView",
      status: "WARNING",
      order_id: null,
      timestamp: "2026-12-12T04:00:03Z",
      is_simulated_timestamp: true,
      payload_hash: "abc123",
      sanitized_payload: { retry: true },
      evidence_summary: "Duplicate retry delivered",
      record_category: "HISTORICAL",
    },
  ],
  counterfactual_events: [
    {
      step: 1,
      event_id: "cf_01",
      event_type: "SIGNAL_RECEIVED",
      source: "TradingView",
      status: "SUCCESS",
      order_id: null,
      timestamp: "2026-12-12T04:00:00Z",
      is_simulated_timestamp: true,
      payload_hash: "abc123",
      sanitized_payload: { qty: 2 },
      evidence_summary: "Initial signal BUY 2 BTC-PERP",
      record_category: "COUNTERFACTUAL",
    },
    {
      step: 2,
      event_id: "cf_02",
      event_type: "DUPLICATE_WEBHOOK_DEDUPLICATED",
      source: "Bot Idempotency",
      status: "DEDUPLICATED",
      order_id: null,
      timestamp: "2026-12-12T04:00:03Z",
      is_simulated_timestamp: true,
      payload_hash: "abc123",
      sanitized_payload: { blocked: true },
      evidence_summary: "Retry deduplicated",
      record_category: "COUNTERFACTUAL",
    },
  ],
  simulated_orderbook: {
    is_simulated: true,
    label: "SIMULATED",
    instrument: "BTC-PERP",
    reference_mid_price: 94250,
    spread: 1.5,
    liquidity_regime: "NORMAL",
    bids: [{ price: 94249, size: 5, cumulative: 5 }],
    asks: [{ price: 94250.5, size: 4, cumulative: 4 }],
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
  assumptions: ["Idempotency active"],
  limitations: ["Simulated"],
  disclaimer: "SIMULATED COUNTERFACTUAL ONLY",
};

describe("TRACEFORGE AI Redesigned Forensic Studio", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(apiClient.fetchHealth).mockResolvedValue(MOCK_HEALTH);
    vi.mocked(apiClient.fetchDashboardSummary).mockResolvedValue(MOCK_DASHBOARD);
    vi.mocked(apiClient.fetchTraces).mockResolvedValue({
      items: [MOCK_TRACE_DETAIL],
      total: 1,
      page: 1,
      page_size: 12,
      total_pages: 1,
    });
    vi.mocked(apiClient.fetchTraceDetail).mockResolvedValue(MOCK_TRACE_DETAIL);
    vi.mocked(apiClient.fetchIncidents).mockResolvedValue([MOCK_INCIDENT]);
    vi.mocked(apiClient.fetchIncidentDetail).mockResolvedValue(MOCK_INCIDENT);
    vi.mocked(apiClient.runInvestigation).mockResolvedValue(MOCK_INVESTIGATION);
    vi.mocked(apiClient.fetchTraceTimeline).mockResolvedValue({
      trace_id: "trc_delta_phantom01",
      instrument: "BTC-PERP",
      bot_id: "bot_delta_btc_01",
      execution_result: "DOUBLE_EXECUTED",
      total_events: 2,
      total_duration_ms: 3000,
      has_branching: true,
      branches: ["primary", "retry_1"],
      first_deviation_event_id: "evt_ph_10",
      warnings: [],
      events: MOCK_TRACE_DETAIL.events.map((e, i) => ({
        ...e,
        utc_display: e.event_timestamp,
        elapsed_from_prev_ms: i === 0 ? null : 3000,
        elapsed_from_start_ms: i === 0 ? 0 : 3000,
        is_deviation_point: e.event_id === "evt_ph_10",
        deviation_reason: e.event_id === "evt_ph_10" ? "Duplicate retry" : null,
      })),
    });
    vi.mocked(apiClient.fetchReplay).mockResolvedValue(MOCK_REPLAY);
    vi.mocked(apiClient.fetchReports).mockResolvedValue([
      {
        report_id: "rep_01",
        trace_id: "trc_delta_phantom01",
        incident_id: "inc_01",
        investigation_id: "inv_01",
        title: "Phantom Double-Execution Report",
        incident_category: "DUPLICATE_EXECUTION",
        instrument: "BTC-PERP",
        bot_id: "bot_delta_btc_01",
        human_review_status: "PENDING_REVIEW",
        generated_at: "2026-12-12T04:01:00Z",
      },
    ]);
    vi.mocked(apiClient.fetchReportDetail).mockResolvedValue({
      report_id: "rep_01",
      trace_id: "trc_delta_phantom01",
      incident_id: "inc_01",
      investigation_id: "inv_01",
      title: "Phantom Double-Execution Report",
      incident_category: "DUPLICATE_EXECUTION",
      instrument: "BTC-PERP",
      bot_id: "bot_delta_btc_01",
      human_review_status: "PENDING_REVIEW",
      generated_at: "2026-12-12T04:01:00Z",
      report_payload: {
        expected_execution: "BUY 2 BTC-PERP",
        actual_execution: "Two fills totalling 4 BTC-PERP",
        incident_summary: "Duplicate retry processed",
        root_cause_findings: { likely_root_cause: "Missing idempotency window" },
        recommended_diagnostic_action: "Add 30s deduplication",
        chronological_events: [],
      },
    });
    vi.mocked(apiClient.getReportExportUrl).mockImplementation(
      (id, fmt) => `/api/reports/${id}/export?format=${fmt}`
    );
    vi.mocked(apiClient.fetchMarketSnapshot).mockResolvedValue({
      available: true,
      is_live: true,
      source_label: "Delta Exchange India Public REST",
      source_env: "delta_india_public_rest",
      symbol: "BTCUSD",
      last_price: 89420.5,
      price_change_24h_pct: 1.85,
      best_bid: 89419,
      best_ask: 89421,
      spread: 2,
      bids: [{ price: 89419, size: 10 }],
      asks: [{ price: 89421, size: 8 }],
      recent_trades: [],
      latency_ms: 42,
      exchange_timestamp: "2026-12-12T10:00:00Z",
      captured_at: "2026-12-12T10:00:00Z",
      ws_status: {
        endpoint: "wss://socket.india.delta.exchange",
        connection_state: "live",
        is_connected: true,
        is_stale: false,
        last_message_at: "2026-12-12T10:00:00Z",
        last_heartbeat_at: null,
        reconnect_attempts: 0,
        last_error: null,
        subscribed_symbols: ["BTCUSD"],
        last_message_preview: { type: "v2/ticker", symbol: "BTCUSD" },
      },
      error: null,
    });
    vi.mocked(apiClient.fetchMarketCandles).mockResolvedValue({
      available: true,
      candles: [{ time: 1700000, label: "10:00", open: 89300, high: 89450, low: 89280, close: 89420, volume: 120 }],
      latency_ms: 35,
      error: null,
    });
    vi.mocked(apiClient.fetchIntegrationsStatus).mockResolvedValue({
      integrations: [
        {
          id: "delta_rest",
          name: "Delta Exchange India Public REST",
          connection_type: "HTTPS REST",
          endpoint: "https://api.india.delta.exchange",
          status: "CONNECTED",
          last_checked_at: "2026-12-12T10:00:00Z",
          last_event: "HTTP 200 BTCUSD",
          latency_ms: 42,
          error_detail: null,
          testable: true,
        },
      ],
      event_logs: [],
    });
    vi.mocked(apiClient.fetchTradingViewStatus).mockResolvedValue({
      receiver_status: "READY",
      webhook_path: "/api/webhooks/tradingview",
      local_test_path: "/api/webhooks/tradingview/test",
      secret_auth_enabled: false,
      external_alerts_received: 0,
      local_test_alerts_received: 0,
      actual_external_alert_received: false,
      official_requirements: {
        allowed_ports: [80, 443],
        ipv4_only: true,
        response_timeout_sec: 3,
        official_source_ips: ["52.89.214.238"],
        tunnel_note: "HTTPS tunnel required for external TradingView alerts.",
      },
      example_alert_payload: { symbol: "BTC-PERP", action: "BUY", qty: 1 },
      last_received_alert: null,
      history: [],
    });
    vi.mocked(apiClient.fetchDeltaAccountSummary).mockResolvedValue({
      authenticated: false,
      environment: "india_prod",
      base_url: "https://api.india.delta.exchange",
      balances: [],
      positions: [],
      recent_orders: [],
      recent_fills: [],
      synced_trace_ids: [],
      error: "No Delta API key configured.",
    });
    vi.mocked(apiClient.fetchDeltaValueCase).mockResolvedValue({
      methodology_note: "Scenario-derived value model",
      live_btc_reference_price: 50000,
      total_traces_monitored: 9,
      total_incidents_diagnosed: 7,
      excess_units_detected_or_blocked: 4,
      protected_notional_usd: 200000,
      duplicate_orders_flagged_or_blocked: 2,
      thin_book_resizes: 1,
      auth_and_ratelimit_diagnostics: 2,
      estimated_slippage_cost_avoided_usd: 160,
      delta_value_pillars: [],
    });
  });

  it("renders the editorial LandingPage with launch actions and interactive signal preview", () => {
    render(
      <TraceProvider>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </TraceProvider>
    );

    expect(screen.getByText(/Every trade has a story\./i)).toBeInTheDocument();
    expect(screen.getByText(/Launch Intelligence Studio/i)).toBeInTheDocument();
    expect(screen.getByText(/Pre-Trade Signal Guard/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Judge Demo/i).length).toBeGreaterThan(0);
  });

  it("navigates from InvestigationsListPage and inspects evidence on InvestigationDetailPage", async () => {
    render(
      <TraceProvider>
        <MemoryRouter initialEntries={["/app/investigations"]}>
          <Routes>
            <Route path="/app/investigations" element={<InvestigationsListPage />} />
            <Route path="/app/investigations/:traceId" element={<InvestigationDetailPage />} />
          </Routes>
        </MemoryRouter>
      </TraceProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("Phantom Double-Execution on BTC-PERP")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Phantom Double-Execution on BTC-PERP"));

    await waitFor(() => {
      expect(screen.getAllByText(/Matching SHA-256 Digest/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/evt_ph_10/i).length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole("button", { name: /Re-run Investigator/i }));
    await waitFor(() => {
      expect(apiClient.runInvestigation).toHaveBeenCalledWith("trc_delta_phantom01");
    });
  });

  it("renders interactive SVG Execution Graph and event inspector on TimelineExplorerPage", async () => {
    render(
      <TraceProvider>
        <MemoryRouter initialEntries={["/app/timeline/trc_delta_phantom01"]}>
          <Routes>
            <Route path="/app/timeline/:traceId" element={<TimelineExplorerPage />} />
          </Routes>
        </MemoryRouter>
      </TraceProvider>
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Interactive execution reconstruction graph")).toBeInTheDocument();
      expect(screen.getByText(/Branching Detected/i)).toBeInTheDocument();
    });
  });

  it("steps forward in ReplayLabPage and displays counterfactual prevention", async () => {
    render(
      <TraceProvider>
        <MemoryRouter initialEntries={["/app/replay/trc_delta_phantom01"]}>
          <Routes>
            <Route path="/app/replay/:traceId" element={<ReplayLabPage />} />
          </Routes>
        </MemoryRouter>
      </TraceProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("With 30s Idempotency Deduplication")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Step Forward/i }));
    await waitFor(() => {
      expect(screen.getByText(/Event 2 of 2/i)).toBeInTheDocument();
    });
  });

  it("submits custom simulation in ScenarioLabPage and renders dynamic output", async () => {
    vi.mocked(apiClient.runCustomSimulation).mockResolvedValue({
      trace: { ...MOCK_TRACE_DETAIL, trace_id: "trc_delta_sim999" },
      investigation: { ...MOCK_INVESTIGATION, trace_id: "trc_delta_sim999" },
      replay: MOCK_REPLAY,
      simulation_summary: "Generated simulation trc_delta_sim999 with duplicate retry prevented.",
    });

    render(
      <TraceProvider>
        <MemoryRouter>
          <ScenarioLabPage />
        </MemoryRouter>
      </TraceProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Run Simulation/i }));

    await waitFor(() => {
      expect(apiClient.runCustomSimulation).toHaveBeenCalledTimes(1);
      expect(screen.getByText("trc_delta_sim999")).toBeInTheDocument();
    });
  });

  it("displays live Delta prices on MarketsPage and dispatches local alert on IntegrationsPage", async () => {
    render(
      <TraceProvider>
        <MemoryRouter>
          <MarketsPage />
        </MemoryRouter>
      </TraceProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("$89,420.5")).toBeInTheDocument();
    });

    vi.mocked(apiClient.ingestTradingViewAlert).mockResolvedValue({
      status: "INGESTED",
      source_mode: "local_test",
      trace_id: "trc_delta_tvtest01",
      event_count: 3,
    });

    render(
      <TraceProvider>
        <MemoryRouter>
          <IntegrationsPage />
        </MemoryRouter>
      </TraceProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("Delta Exchange India Public REST")).toBeInTheDocument();
    });

    const sendBtn = screen.getByRole("button", { name: /Send Local Test Alert/i });
    fireEvent.submit(sendBtn.closest("form")!);
    await waitFor(() => {
      expect(apiClient.ingestTradingViewAlert).toHaveBeenCalledTimes(1);
      expect(screen.getByText("trc_delta_tvtest01")).toBeInTheDocument();
    });
  });

  it("renders TracesPage and ReportsPage export links", async () => {
    render(
      <TraceProvider>
        <MemoryRouter>
          <TracesPage />
        </MemoryRouter>
      </TraceProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("trc_delta_phantom01")).toBeInTheDocument();
    });

    render(
      <TraceProvider>
        <MemoryRouter initialEntries={["/app/reports/trc_delta_phantom01"]}>
          <Routes>
            <Route path="/app/reports/:traceId" element={<ReportsPage />} />
          </Routes>
        </MemoryRouter>
      </TraceProvider>
    );

    await waitFor(() => {
      const pdfLink = screen.getByRole("link", { name: /Download PDF/i });
      expect(pdfLink).toHaveAttribute(
        "href",
        "/api/reports/trc_delta_phantom01/export?format=pdf"
      );
    });
  });

  it("evaluates live Delta L2 Signal Guard decision on SignalGuardPage", async () => {
    vi.mocked(apiClient.evaluateSignalGuard).mockResolvedValue({
      trace_id: "trc_delta_guard_7788",
      decision: "BLOCK",
      reason_code: "DUPLICATE_WEBHOOK_SUPPRESSED",
      rule_summary: "BLOCKED duplicate webhook retry within 30s.",
      ai_explanation: "Gemini live rationale: blocked duplicate order.",
      ai_mode: "GEMINI_EVIDENCE_GROUNDED",
      requested_size: 2,
      recommended_size: 0,
      protected_notional_usd: 95000,
      market_context: {
        symbol: "BTCUSD",
        is_live: true,
        source_label: "Delta Exchange India Public REST",
        last_price: 47500,
        best_bid: 47499,
        best_ask: 47501,
        spread: 2,
        spread_bps: 0.42,
        sweep: {
          book_levels_used: 5,
          best_quote: 47501,
          available_book_size: 100,
          estimated_vwap: 47501,
          estimated_slippage_bps: 0.2,
          max_size_within_tolerance: 100,
        },
      },
      hedge_suggestion: null,
      delta_order_preview: { executed_live: false },
    });

    render(
      <TraceProvider>
        <MemoryRouter>
          <SignalGuardPage />
        </MemoryRouter>
      </TraceProvider>
    );

    const evalBtn = screen.getByRole("button", { name: /Evaluate Signal on Live Delta L2/i });
    fireEvent.submit(evalBtn.closest("form")!);

    await waitFor(() => {
      expect(apiClient.evaluateSignalGuard).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/DUPLICATE_WEBHOOK_SUPPRESSED/i)).toBeInTheDocument();
      expect(screen.getByText("trc_delta_guard_7788")).toBeInTheDocument();
    });
  });
});
