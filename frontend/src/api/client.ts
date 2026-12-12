import axios from "axios";
import type {
  AppSettings,
  CustomSimulationRequest,
  CustomSimulationResponse,
  DashboardSummary,
  HealthResponse,
  Incident,
  Investigation,
  PaginatedTraces,
  PatternIntelligence,
  ReplayResponse,
  ReportDetail,
  ReportSummary,
  TimelineResponse,
  TraceDetail,
} from "../types";

export const api = axios.create({
  baseURL: "/api",
  timeout: 15000,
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
  const { data } = await api.post("/webhooks/tradingview", alert);
  return data;
}
