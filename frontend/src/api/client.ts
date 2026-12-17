import axios from "axios";
import type {
  AppSettings,
  CustomSimulationRequest,
  CustomSimulationResponse,
  DashboardSummary,
  DeltaAccountSnapshot,
  DeltaValueResponse,
  HealthResponse,
  Incident,
  IntegrationsStatusResponse,
  Investigation,
  MarketCandle,
  MarketSnapshotResponse,
  PaginatedTraces,
  PatternIntelligence,
  ReplayResponse,
  ReportDetail,
  ReportSummary,
  SignalGuardResponse,
  TimelineResponse,
  TraceDetail,
  TradingViewStatusResponse,
} from "../types";

const ADMIN_TOKEN_KEY = "traceforge:adminToken";

export function resolveApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/+$/, "");
  if (!raw) return "/api";
  return raw.endsWith("/api") ? raw : `${raw}/api`;
}

export const API_BASE_URL = resolveApiBaseUrl();

export function getBackendDocsUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/+$/, "");
  if (!raw) return "/docs";
  const root = raw.endsWith("/api") ? raw.slice(0, -4) : raw;
  return `${root}/docs`;
}

export function getAdminToken(): string {
  try {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setAdminToken(token: string): void {
  try {
    if (token.trim()) {
      sessionStorage.setItem(ADMIN_TOKEN_KEY, token.trim());
    } else {
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {
    // ignore
  }
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 35000,
});

api.interceptors.request.use((config) => {
  const token = getAdminToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers["X-Admin-Token"] = token;
  }
  return config;
});

export async function fetchHealth(): Promise<HealthResponse> {
  const { data } = await api.get<HealthResponse>("/health");
  return data;
}

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  const { data } = await api.get<DashboardSummary>("/dashboard/summary");
  return data;
}

export async function fetchTraces(params: {
  search?: string;
  status?: string;
  execution_result?: string;
  instrument?: string;
  bot_id?: string;
  sort_by?: string;
  sort_dir?: string;
  page?: number;
  page_size?: number;
}): Promise<PaginatedTraces> {
  const { data } = await api.get<PaginatedTraces>("/traces", { params });
  return data;
}

export async function fetchTraceDetail(traceId: string): Promise<TraceDetail> {
  const { data } = await api.get<TraceDetail>(`/traces/${traceId}`);
  return data;
}

export async function fetchTraceTimeline(traceId: string): Promise<TimelineResponse> {
  const { data } = await api.get<TimelineResponse>(`/traces/${traceId}/timeline`);
  return data;
}

export async function runInvestigation(traceId: string): Promise<Investigation> {
  const { data } = await api.post<Investigation>(`/traces/${traceId}/investigate`);
  return data;
}

export async function ingestSimulatedEvent(payload: Record<string, unknown>) {
  const { data } = await api.post("/traces/ingest", payload);
  return data;
}

export async function fetchIncidents(params?: {
  category?: string;
  severity?: string;
}): Promise<Incident[]> {
  const { data } = await api.get<Incident[]>("/incidents", { params });
  return data;
}

export async function fetchIncidentDetail(incidentId: string): Promise<Incident> {
  const { data } = await api.get<Incident>(`/incidents/${incidentId}`);
  return data;
}

export async function updateReviewStatus(
  investigationId: string,
  human_review_status: "PENDING_REVIEW" | "APPROVED" | "DISMISSED"
): Promise<Investigation> {
  const { data } = await api.patch<Investigation>(
    `/investigations/${investigationId}/review`,
    { human_review_status }
  );
  return data;
}

export async function fetchReplay(traceId: string): Promise<ReplayResponse> {
  const { data } = await api.get<ReplayResponse>(`/replay/${traceId}`);
  return data;
}

export async function fetchPatterns(): Promise<PatternIntelligence> {
  const { data } = await api.get<PatternIntelligence>("/patterns");
  return data;
}

export async function fetchReports(): Promise<ReportSummary[]> {
  const { data } = await api.get<ReportSummary[]>("/reports");
  return data;
}

export async function fetchReportDetail(traceId: string): Promise<ReportDetail> {
  const { data } = await api.get<ReportDetail>(`/reports/${traceId}`);
  return data;
}

export function getReportExportUrl(
  traceId: string,
  format: "pdf" | "json" | "html" = "pdf"
): string {
  return `${API_BASE_URL}/reports/${encodeURIComponent(traceId)}/export?format=${format}`;
}

export async function loadDemoScenarios(forceReload = false) {
  const { data } = await api.post(`/demo/load?force_reload=${forceReload}`);
  return data;
}

export async function resetDemoScenarios() {
  const { data } = await api.delete("/demo/reset");
  return data;
}

export async function runCustomSimulation(
  req: CustomSimulationRequest
): Promise<CustomSimulationResponse> {
  const { data } = await api.post<CustomSimulationResponse>("/simulations/run", req);
  return data;
}

export async function fetchSettings(): Promise<AppSettings> {
  const { data } = await api.get<AppSettings>("/settings");
  return data;
}

export async function updateSettings(
  patch: Partial<Pick<AppSettings, "investigation_mode" | "idempotency_window_sec" | "latency_warning_threshold_ms" | "slippage_warning_bps" | "judge_demo_mode">>
): Promise<AppSettings> {
  const { data } = await api.put<AppSettings>("/settings", patch);
  return data;
}

export async function fetchAdapterExamples(): Promise<Record<string, any>> {
  const { data } = await api.get("/adapters/examples");
  return data;
}

export async function ingestTradingViewAlert(alert: Record<string, unknown>) {
  const { data } = await api.post("/webhooks/tradingview/test", alert);
  return data;
}

export async function fetchMarketSnapshot(symbol = "BTCUSD", persist = true): Promise<MarketSnapshotResponse> {
  const { data } = await api.get<MarketSnapshotResponse>("/markets/snapshot", {
    params: { symbol, persist },
  });
  return data;
}

export async function fetchMarketCandles(
  symbol = "BTCUSD",
  resolution = "5m",
  hours = 4
): Promise<{ available: boolean; candles: MarketCandle[]; latency_ms: number | null; error: string | null }> {
  const { data } = await api.get("/markets/candles", {
    params: { symbol, resolution, hours },
  });
  return data;
}

export async function fetchMarketStreamStatus() {
  const { data } = await api.get("/markets/stream-status");
  return data;
}

export async function testDeltaRest(symbol = "BTCUSD"): Promise<MarketSnapshotResponse> {
  const { data } = await api.post<MarketSnapshotResponse>("/markets/test-rest", null, {
    params: { symbol },
  });
  return data;
}

export async function testDeltaWs() {
  const { data } = await api.post("/markets/test-ws");
  return data;
}

export async function fetchTradingViewStatus(): Promise<TradingViewStatusResponse> {
  const { data } = await api.get<TradingViewStatusResponse>("/webhooks/tradingview/status");
  return data;
}

export async function fetchIntegrationsStatus(): Promise<IntegrationsStatusResponse> {
  const { data } = await api.get<IntegrationsStatusResponse>("/integrations/status");
  return data;
}

export async function testIntegrationConnection(integrationId: string) {
  const { data } = await api.post(`/integrations/${integrationId}/test`);
  return data;
}

export async function evaluateSignalGuard(payload: {
  symbol: string;
  side: "BUY" | "SELL";
  order_size: number;
  slippage_tolerance_bps: number;
  duplicate_window_sec: number;
  webhook_attempt: number;
  strategy_name?: string;
  use_live_delta_book?: boolean;
}): Promise<SignalGuardResponse> {
  const { data } = await api.post<SignalGuardResponse>("/guard/evaluate", payload);
  return data;
}

export async function fetchDeltaValueCase(): Promise<DeltaValueResponse> {
  const { data } = await api.get<DeltaValueResponse>("/dashboard/delta-value");
  return data;
}

export async function fetchDeltaAccountSummary(environment = "india_prod"): Promise<DeltaAccountSnapshot> {
  const { data } = await api.get<DeltaAccountSnapshot>("/delta/account/summary", {
    params: { environment },
  });
  return data;
}

export async function testDeltaAccountConnection(payload: {
  api_key?: string;
  api_secret?: string;
  environment: "india_prod" | "india_testnet";
  sync_traces: boolean;
}): Promise<DeltaAccountSnapshot> {
  const { data } = await api.post<DeltaAccountSnapshot>("/delta/account/test", payload);
  return data;
}
