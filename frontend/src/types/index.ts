export interface SafetyPolicy {
  read_only_mode: boolean;
  can_place_real_orders: boolean;
  can_modify_positions: boolean;
  can_cancel_orders: boolean;
  can_access_real_exchange: boolean;
  can_auto_modify_bot_config: boolean;
  requires_human_approval_for_changes: boolean;
}

export interface HealthResponse {
  status: string;
  app_name: string;
  version: string;
  tagline: string;
  database_connected: boolean;
  database_dialect?: string;
  environment?: string;
  public_demo_mode?: boolean;
  stored_traces: number;
  demo_mode: boolean;
  gemini_configured: boolean;
  gemini_model: string;
  ai_status: "gemini_ready" | "deterministic_fallback";
  websocket_clients: number;
  websocket_endpoint: string;
  delta_ws_state?: string;
  delta_ws_connected?: boolean;
  safety_policy: SafetyPolicy;
}

export interface MarketLevel {
  price: number | null;
  size: number | null;
  depth?: number | null;
}

export interface MarketTrade {
  symbol: string;
  price: number | null;
  size: number | null;
  buyer_role?: string;
  seller_role?: string;
  timestamp: string;
}

export interface MarketSnapshotResponse {
  available: boolean;
  is_live: boolean;
  source_label: string;
  source_env: string;
  symbol: string;
  last_price: number | null;
  mark_price?: number | null;
  spot_price?: number | null;
  price_change_24h_pct?: number | null;
  high_24h?: number | null;
  low_24h?: number | null;
  best_bid?: number | null;
  best_ask?: number | null;
  spread?: number | null;
  volume_24h?: number | null;
  funding_rate?: number | null;
  bids: MarketLevel[];
  asks: MarketLevel[];
  recent_trades: MarketTrade[];
  latency_ms: number | null;
  exchange_timestamp: string | null;
  captured_at: string | null;
  ws_status?: {
    endpoint: string;
    connection_state: string;
    is_connected: boolean;
    is_stale: boolean;
    last_message_at: string | null;
    last_heartbeat_at: string | null;
    reconnect_attempts: number;
    last_error: string | null;
    subscribed_symbols: string[];
    last_message_preview: Record<string, unknown> | null;
  };
  error: string | null;
  recorded_fallback_available?: boolean;
  recorded_fallback?: {
    snapshot_id: string;
    symbol: string;
    source_label: string;
    last_price: number | null;
    best_bid: number | null;
    best_ask: number | null;
    spread: number | null;
    bids: MarketLevel[];
    asks: MarketLevel[];
    recent_trades: MarketTrade[];
    captured_at: string;
  } | null;
}

export interface MarketCandle {
  time: number;
  label: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface TradingViewStatusResponse {
  receiver_status: string;
  webhook_path: string;
  local_test_path: string;
  secret_auth_enabled: boolean;
  external_alerts_received: number;
  local_test_alerts_received: number;
  actual_external_alert_received: boolean;
  official_requirements: {
    allowed_ports: number[];
    ipv4_only: boolean;
    response_timeout_sec: number;
    official_source_ips: string[];
    tunnel_note: string;
  };
  example_alert_payload: Record<string, unknown>;
  last_received_alert: {
    alert_id: string;
    trace_id: string | null;
    signal_id: string | null;
    symbol: string;
    action: string;
    qty: number;
    price: number | null;
    source_mode: string;
    validation_status: string;
    received_at: string;
  } | null;
  history: Array<{
    alert_id: string;
    trace_id: string | null;
    signal_id: string | null;
    symbol: string;
    action: string;
    qty: number;
    price: number | null;
    source_mode: string;
    validation_status: string;
    error_detail?: string | null;
    received_at: string;
  }>;
}

export interface IntegrationItem {
  id: string;
  name: string;
  connection_type: string;
  endpoint: string;
  status: string;
  last_checked_at: string | null;
  last_event: string;
  latency_ms: number | null;
  error_detail: string | null;
  testable: boolean;
}

export interface IntegrationsStatusResponse {
  integrations: IntegrationItem[];
  event_logs: Array<{
    log_id: string;
    integration_name: string;
    status: string;
    latency_ms: number | null;
    message: string;
    detail: Record<string, unknown>;
    created_at: string;
  }>;
}

export interface ExecutionEvent {
  id: number;
  trace_id: string;
  event_id: string;
  event_type: string;
  sequence_index: number;
  branch_id: string;
  bot_id: string;
  instrument: string;
  order_id: string | null;
  event_timestamp: string;
  timestamp_precision: string;
  is_simulated_timestamp: boolean;
  source: string;
  payload_hash: string;
  sanitized_payload: Record<string, unknown>;
  status: string;
  correlation_info: Record<string, unknown>;
  related_event_ids: string[];
  evidence_summary: string;
}

export interface WebhookDelivery {
  delivery_id: string;
  trace_id: string;
  event_id: string;
  attempt_number: number;
  payload_hash: string;
  ack_latency_ms: number | null;
  deduplicated: boolean;
  status: string;
  received_at: string;
}

export interface SimulatedOrder {
  order_id: string;
  trace_id: string;
  client_order_id: string | null;
  instrument: string;
  side: string;
  requested_qty: number;
  filled_qty: number;
  limit_price: number | null;
  avg_fill_price: number | null;
  status: string;
  created_at: string;
}

export interface EvidenceItem {
  label:
    | "OBSERVED FACT"
    | "RULE-BASED FINDING"
    | "AI-GENERATED EXPLANATION"
    | "SIMULATED COUNTERFACTUAL";
  title: string;
  detail: string;
  event_id: string | null;
  timestamp: string | null;
  payload_hash: string | null;
}

export interface Investigation {
  investigation_id: string;
  trace_id: string;
  incident_id: string | null;
  fault_domain: string;
  investigation_mode: string;
  what_happened: string;
  expected_behavior: string;
  actual_behavior: string;
  deviation_point: string;
  deviation_event_id: string | null;
  likely_root_cause: string;
  evidence_items: EvidenceItem[];
  supporting_event_ids: string[];
  alternative_explanations: string[];
  missing_evidence: string[];
  evidence_strength: string;
  evidence_strength_criteria: string[];
  confidence_score: number;
  confidence_label: string;
  confidence_justification: string;
  ai_explanation: string;
  recommended_action: string;
  human_review_required: boolean;
  human_review_status: "PENDING_REVIEW" | "APPROVED" | "DISMISSED";
  data_limitations: string[];
  created_at: string;
}

export interface TraceSummary {
  trace_id: string;
  bot_id: string;
  instrument: string;
  strategy_name: string;
  expected_side: string;
  expected_qty: number;
  observed_qty: number;
  expected_order_count: number;
  observed_order_count: number;
  execution_result: string;
  status: string;
  is_simulated: boolean;
  scenario_key: string | null;
  started_at: string;
  completed_at: string | null;
  event_count: number;
  incident_count: number;
  latest_event_type: string | null;
}

export interface Incident {
  incident_id: string;
  trace_id: string;
  title: string;
  category: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  status: string;
  bot_id: string;
  instrument: string;
  summary: string;
  is_featured: boolean;
  detected_at: string;
  trace?: TraceSummary | null;
  investigation?: Investigation | null;
}

export interface TraceDetail extends TraceSummary {
  events: ExecutionEvent[];
  webhook_deliveries: WebhookDelivery[];
  simulated_orders: SimulatedOrder[];
  incidents: Incident[];
  latest_investigation: Investigation | null;
}

export interface PaginatedTraces {
  items: TraceSummary[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface TimelineNode {
  event_id: string;
  event_type: string;
  sequence_index: number;
  branch_id: string;
  source: string;
  status: string;
  event_timestamp: string;
  utc_display: string;
  timestamp_precision: string;
  is_simulated_timestamp: boolean;
  elapsed_from_prev_ms: number | null;
  elapsed_from_start_ms: number | null;
  order_id: string | null;
  payload_hash: string;
  sanitized_payload: Record<string, unknown>;
  correlation_info: Record<string, unknown>;
  related_event_ids: string[];
  evidence_summary: string;
  is_deviation_point: boolean;
  deviation_reason: string | null;
}

export interface TimelineWarning {
  code: string;
  severity: string;
  message: string;
  affected_event_ids: string[];
}

export interface TimelineResponse {
  trace_id: string;
  instrument: string;
  bot_id: string;
  execution_result: string;
  total_events: number;
  total_duration_ms: number | null;
  has_branching: boolean;
  branches: string[];
  first_deviation_event_id: string | null;
  warnings: TimelineWarning[];
  events: TimelineNode[];
}

export interface ReplayEvent {
  step: number;
  event_id: string;
  event_type: string;
  branch_id?: string;
  source: string;
  status: string;
  order_id: string | null;
  timestamp: string;
  is_simulated_timestamp: boolean;
  payload_hash: string;
  sanitized_payload: Record<string, unknown>;
  evidence_summary: string;
  record_category: string;
}

export interface OrderbookLevel {
  price: number;
  size: number;
  cumulative: number;
  note?: string;
}

export interface ReplayResponse {
  session_id: string;
  trace_id: string;
  instrument: string;
  bot_id: string;
  execution_result: string;
  counterfactual_title: string;
  counterfactual_description: string;
  original_events: ReplayEvent[];
  counterfactual_events: ReplayEvent[];
  simulated_orderbook: {
    is_simulated: boolean;
    label: string;
    instrument: string;
    reference_mid_price: number;
    spread: number;
    liquidity_regime: string;
    bids: OrderbookLevel[];
    asks: OrderbookLevel[];
  };
  outcome_comparison: {
    expected_qty: number;
    observed_qty: number;
    counterfactual_qty: number;
    expected_orders: number;
    observed_orders: number;
    counterfactual_orders: number;
    prevented_excess_exposure: number;
  };
  assumptions: string[];
  limitations: string[];
  disclaimer: string;
}

export interface PatternItem {
  pattern_id: string;
  pattern_type: string;
  title: string;
  description: string;
  affected_trace_count: number;
  affected_trace_ids: string[];
  affected_bot_ids: string[];
  severity: string;
  recommendation: string;
  evidence_note: string;
  first_observed_at: string | null;
  most_recent_at: string | null;
  updated_at: string;
}

export interface PatternIntelligence {
  total_traces_analyzed: number;
  total_incidents_analyzed: number;
  dataset_adequacy_note: string;
  category_counts: Array<{ category: string; count: number }>;
  time_distribution: Array<{ bucket: string; incidents: number }>;
  bot_breakdown: Array<{ bot_id: string; traces: number; incidents: number }>;
  patterns: PatternItem[];
}

export interface ReportSummary {
  report_id: string;
  trace_id: string;
  incident_id: string | null;
  investigation_id: string | null;
  title: string;
  incident_category: string;
  instrument: string;
  bot_id: string;
  human_review_status: string;
  generated_at: string;
}

export interface ReportDetail extends ReportSummary {
  report_payload: Record<string, any>;
}

export interface DashboardSummary {
  metrics: {
    total_execution_traces: number;
    total_incidents: number;
    open_investigations: number;
    duplicate_execution_alerts: number;
    authentication_failures: number;
    rate_limit_events: number;
  };
  category_distribution: Array<{ category: string; count: number }>;
  severity_distribution: Array<{ severity: string; count: number }>;
  events_over_time: Array<{ time: string; events: number; anomalies: number }>;
  incident_trends: Array<{ time: string; incidents: number }>;
  recent_activity: Array<{
    trace_id: string;
    instrument: string;
    bot_id: string;
    event: string;
    execution_result: string;
    status: string;
    timestamp: string;
  }>;
  featured_incident: Incident | null;
}

export interface CustomSimulationRequest {
  instrument: "BTC-PERP" | "ETH-PERP" | "SOL-PERP" | "BTC-OPT-SIM";
  side: "BUY" | "SELL";
  intended_qty: number;
  webhook_deliveries: number;
  ack_delay_ms: number;
  retry_interval_ms: number;
  auth_valid: boolean;
  rate_limit_hit: boolean;
  liquidity_profile: "DEEP" | "THIN" | "SLIPPAGE_SHOCK";
  idempotency_enabled: boolean;
  idempotency_window_sec: number;
  bot_id: string;
}

export interface CustomSimulationResponse {
  trace: TraceDetail;
  investigation: Investigation;
  replay: ReplayResponse;
  simulation_summary: string;
}

export interface AppSettings {
  investigation_mode:
    | "GEMINI_EVIDENCE_GROUNDED"
    | "DETERMINISTIC_FALLBACK"
    | "DETERMINISTIC_RULES_ONLY";
  idempotency_window_sec: number;
  latency_warning_threshold_ms: number;
  slippage_warning_bps: number;
  judge_demo_mode: boolean;
  llm_adapter_available: boolean;
  gemini_configured: boolean;
  gemini_model: string;
  updated_at: string;
}

export interface SignalGuardResponse {
  trace_id: string;
  decision: "ALLOW" | "RESIZE" | "BLOCK";
  reason_code: string;
  rule_summary: string;
  ai_explanation: string;
  ai_mode: string;
  requested_size: number;
  recommended_size: number;
  protected_notional_usd: number;
  market_context: {
    symbol: string;
    is_live: boolean;
    source_label: string;
    last_price: number;
    best_bid: number;
    best_ask: number;
    spread: number;
    spread_bps: number;
    sweep: {
      book_levels_used: number;
      best_quote: number;
      available_book_size: number;
      estimated_vwap: number;
      estimated_slippage_bps: number;
      max_size_within_tolerance: number;
    };
  };
  hedge_suggestion: {
    action: string;
    remaining_qty: number;
    hedge_side: string;
  } | null;
  delta_order_preview: Record<string, unknown>;
}

export interface DeltaValueResponse {
  methodology_note: string;
  live_btc_reference_price: number;
  total_traces_monitored: number;
  total_incidents_diagnosed: number;
  excess_units_detected_or_blocked: number;
  protected_notional_usd: number;
  duplicate_orders_flagged_or_blocked: number;
  thin_book_resizes: number;
  auth_and_ratelimit_diagnostics: number;
  estimated_slippage_cost_avoided_usd: number;
  delta_value_pillars: Array<{ title: string; impact: string }>;
}

export interface DeltaAccountSnapshot {
  authenticated: boolean;
  environment: string;
  base_url: string;
  key_prefix?: string;
  latency_ms?: number;
  balances: Array<{ asset: unknown; balance: unknown; available_balance: unknown }>;
  positions: Array<Record<string, unknown>>;
  recent_orders: Array<Record<string, unknown>>;
  recent_fills: Array<Record<string, unknown>>;
  synced_trace_ids: string[];
  error: string | null;
}
