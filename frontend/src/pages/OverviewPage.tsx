import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CopyX,
  FileText,
  Gauge,
  GitCommitHorizontal,
  KeyRound,
  PlaySquare,
  RefreshCw,
  SearchCheck,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchDashboardSummary, loadDemoScenarios } from "../api/client";
import type { DashboardSummary } from "../types";
import { EmptyState, ErrorState, LoadingState } from "../components/EmptyState";
import { MetricCard } from "../components/MetricCard";
import { StatusBadge } from "../components/StatusBadge";

const SEVERITY_COLORS: Record<string, string> = {
  CRITICAL: "#F05252",
  HIGH: "#F5B942",
  MEDIUM: "#39BDF8",
  LOW: "#94A3B8",
};

export const OverviewPage: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadingDemo, setReloadingDemo] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDashboardSummary();
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard telemetry.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const handler = () => load();
    window.addEventListener("traceforge:refresh", handler);
    return () => window.removeEventListener("traceforge:refresh", handler);
  }, []);

  const handleLoadDemo = async () => {
    setReloadingDemo(true);
    setToast(null);
    try {
      const res = await loadDemoScenarios(false);
      setToast(res.message);
      await load();
      window.dispatchEvent(new CustomEvent("traceforge:refresh"));
    } finally {
      setReloadingDemo(false);
    }
  };

  if (loading) return <LoadingState message="Loading Execution Intelligence Overview..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  const isEmpty = data.metrics.total_execution_traces === 0;
  const featured = data.featured_incident;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">
            Execution Intelligence Overview
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Monitor automated execution, investigate anomalies and understand every trading event.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleLoadDemo}
            disabled={reloadingDemo}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#263449] bg-[#111B2D] px-3 py-1.5 text-sm font-medium text-[#F1F5F9] hover:border-[#39BDF8]/50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 text-[#39BDF8] ${reloadingDemo ? "animate-spin" : ""}`} />
            <span>{reloadingDemo ? "Loading..." : "Load Demo Scenarios"}</span>
          </button>
          <button
            onClick={() => navigate("/traces")}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#39BDF8] px-3.5 py-1.5 text-sm font-semibold text-[#080D18] hover:bg-[#5ecbfa]"
          >
            <span>Explore Traces</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-lg border border-[#39BDF8]/40 bg-[#39BDF8]/10 px-4 py-2.5 text-xs text-[#F1F5F9]">
          {toast}
        </div>
      )}

      {isEmpty ? (
        <EmptyState
          title="No Execution Telemetry Loaded"
          description="The SQLite datastore is currently empty. Load the synthetic Delta AlgoHub scenarios (including Phantom Double-Execution) or ingest simulated webhook events."
          actionLabel="Load Synthetic Demo Scenarios"
          onAction={handleLoadDemo}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <MetricCard
              label="Execution Traces"
              value={data.metrics.total_execution_traces}
              subtext="Unified trace records"
              icon={Activity}
              tone="cyan"
              onClick={() => navigate("/traces")}
            />
            <MetricCard
              label="Total Incidents"
              value={data.metrics.total_incidents}
              subtext="Detected anomalies"
              icon={AlertTriangle}
              tone="critical"
              onClick={() => navigate("/investigations")}
            />
            <MetricCard
              label="Open Investigations"
              value={data.metrics.open_investigations}
              subtext="Awaiting human review"
              icon={SearchCheck}
              tone="warning"
              onClick={() => navigate("/investigations")}
            />
            <MetricCard
              label="Duplicate Execution"
              value={data.metrics.duplicate_execution_alerts}
              subtext="Double-fill alerts"
              icon={CopyX}
              tone="critical"
              onClick={() => navigate("/traces?execution_result=DOUBLE_EXECUTED")}
            />
            <MetricCard
              label="Auth Failures"
              value={data.metrics.authentication_failures}
              subtext="HMAC / timestamp errors"
              icon={KeyRound}
              tone="warning"
              onClick={() => navigate("/traces?execution_result=REJECTED_AUTH")}
            />
            <MetricCard
              label="Rate-Limit Events"
              value={data.metrics.rate_limit_events}
              subtext="HTTP 429 throttle hits"
              icon={Gauge}
              tone="violet"
              onClick={() => navigate("/traces?execution_result=REJECTED_RATE_LIMIT")}
            />
          </div>

          {featured && (
            <div className="rounded-lg border border-[#F05252]/40 bg-[#111B2D] p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-2 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded bg-[#F05252]/15 px-2 py-0.5 text-xs font-semibold text-[#F05252] border border-[#F05252]/30">
                      <AlertOctagon className="h-3.5 w-3.5" />
                      FEATURED CRITICAL INCIDENT
                    </span>
                    <StatusBadge value={featured.severity} />
                    <StatusBadge value={featured.category} />
                    <span className="font-mono text-xs text-[#39BDF8]">{featured.trace_id}</span>
                  </div>
                  <h2 className="text-lg font-semibold text-[#F1F5F9]">{featured.title}</h2>
                  <p className="text-sm leading-relaxed text-[#94A3B8]">{featured.summary}</p>
                </div>

                {featured.trace && (
                  <div className="grid grid-cols-2 gap-3 rounded-md border border-[#263449] bg-[#172338] p-3.5 text-xs shrink-0">
                    <div>
                      <div className="text-[#94A3B8] uppercase text-[10px]">Expected Intent</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-[#22C55E]">
                        {featured.trace.expected_side} {featured.trace.expected_qty} {featured.instrument}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#94A3B8] uppercase text-[10px]">Observed Exposure</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-[#F05252]">
                        {featured.trace.observed_qty} {featured.instrument} ({featured.trace.observed_order_count} orders)
                      </div>
                    </div>
                    <div>
                      <div className="text-[#94A3B8] uppercase text-[10px]">Bot Workflow</div>
                      <div className="mt-0.5 font-mono text-[#F1F5F9]">{featured.bot_id}</div>
                    </div>
                    <div>
                      <div className="text-[#94A3B8] uppercase text-[10px]">Evidence Strength</div>
                      <div className="mt-0.5 font-mono text-[#39BDF8]">
                        {featured.investigation?.evidence_strength || "STRONG"}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-[#263449] pt-4">
                <button
                  onClick={() => navigate(`/investigations/${featured.trace_id}`)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#39BDF8] px-3 py-1.5 text-xs font-semibold text-[#080D18] hover:bg-[#5ecbfa]"
                >
                  <SearchCheck className="h-3.5 w-3.5" />
                  <span>Open Forensic Investigation</span>
                </button>
                <button
                  onClick={() => navigate(`/timeline/${featured.trace_id}`)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#263449] bg-[#172338] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#39BDF8]/50"
                >
                  <GitCommitHorizontal className="h-3.5 w-3.5 text-[#39BDF8]" />
                  <span>Execution Timeline</span>
                </button>
                <button
                  onClick={() => navigate(`/replay/${featured.trace_id}`)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#263449] bg-[#172338] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#8B7CFF]/50"
                >
                  <PlaySquare className="h-3.5 w-3.5 text-[#8B7CFF]" />
                  <span>Counterfactual Replay</span>
                </button>
                <button
                  onClick={() => navigate(`/reports/${featured.trace_id}`)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#263449] bg-[#172338] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#39BDF8]/50"
                >
                  <FileText className="h-3.5 w-3.5 text-[#22C55E]" />
                  <span>Incident Report</span>
                </button>
              </div>
            </div>
          )}

          {/* 4 Analytics Charts with clickable drill-down */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-4">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">
                Incident Distribution by Fault Domain
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Click any fault-domain bar to filter the Investigations Console
              </p>
              <div className="mt-4 h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.category_distribution}>
                    <CartesianGrid stroke="#263449" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="category" stroke="#94A3B8" fontSize={10} />
                    <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#172338",
                        borderColor: "#263449",
                        color: "#F1F5F9",
                        fontSize: "12px",
                      }}
                    />
                    <Bar
                      dataKey="count"
                      fill="#39BDF8"
                      radius={[4, 4, 0, 0]}
                      className="cursor-pointer"
                      onClick={(entry) => {
                        if (entry?.category) {
                          navigate(`/investigations?category=${encodeURIComponent(entry.category)}`);
                        }
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-4">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">
                Execution Events & Anomalies Over Time (UTC)
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Total ingested events vs abnormal/flagged events per hour
              </p>
              <div className="mt-4 h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.events_over_time}>
                    <CartesianGrid stroke="#263449" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="time" stroke="#94A3B8" fontSize={11} />
                    <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#172338",
                        borderColor: "#263449",
                        color: "#F1F5F9",
                        fontSize: "12px",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="events"
                      stroke="#39BDF8"
                      fill="#39BDF8"
                      fillOpacity={0.18}
                      name="Total Events"
                    />
                    <Area
                      type="monotone"
                      dataKey="anomalies"
                      stroke="#F05252"
                      fill="#F05252"
                      fillOpacity={0.2}
                      name="Anomalies"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-4">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">
                Incident Severity Distribution
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Click any severity bar to inspect matching incidents
              </p>
              <div className="mt-4 h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.severity_distribution}>
                    <CartesianGrid stroke="#263449" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="severity" stroke="#94A3B8" fontSize={11} />
                    <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#172338",
                        borderColor: "#263449",
                        color: "#F1F5F9",
                        fontSize: "12px",
                      }}
                    />
                    <Bar
                      dataKey="count"
                      radius={[4, 4, 0, 0]}
                      className="cursor-pointer"
                      onClick={(entry) => {
                        if (entry?.severity) {
                          navigate(`/investigations?severity=${encodeURIComponent(entry.severity)}`);
                        }
                      }}
                    >
                      {data.severity_distribution.map((entry) => (
                        <Cell
                          key={entry.severity}
                          fill={SEVERITY_COLORS[entry.severity] || "#39BDF8"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-4">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">
                Recent Incident Trend (UTC Hour Buckets)
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Chronological incidence density across stored traces
              </p>
              <div className="mt-4 h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.incident_trends}>
                    <CartesianGrid stroke="#263449" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="time" stroke="#94A3B8" fontSize={11} />
                    <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#172338",
                        borderColor: "#263449",
                        color: "#F1F5F9",
                        fontSize: "12px",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="incidents"
                      stroke="#8B7CFF"
                      fill="#8B7CFF"
                      fillOpacity={0.22}
                      name="Incidents"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-[#263449] bg-[#111B2D] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#263449] px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold text-[#F1F5F9]">Recent Execution Traces</h3>
                <p className="text-xs text-[#94A3B8]">
                  Click any trace to open its unified forensic execution record
                </p>
              </div>
              <button
                onClick={() => navigate("/traces")}
                className="text-xs font-medium text-[#39BDF8] hover:underline"
              >
                View All Traces →
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#263449] bg-[#0B1220] text-[#94A3B8] uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-2.5">Trace ID</th>
                    <th className="px-4 py-2.5">Instrument</th>
                    <th className="px-4 py-2.5">Bot</th>
                    <th className="px-4 py-2.5">Latest Event</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Timestamp (UTC)</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#263449]">
                  {data.recent_activity.map((row) => (
                    <tr
                      key={row.trace_id}
                      onClick={() => navigate(`/traces/${row.trace_id}`)}
                      className="cursor-pointer hover:bg-[#172338]/70 transition-colors"
                    >
                      <td className="px-4 py-3 font-mono font-medium text-[#39BDF8]">
                        {row.trace_id}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#F1F5F9]">{row.instrument}</td>
                      <td className="px-4 py-3 font-mono text-[#94A3B8]">{row.bot_id}</td>
                      <td className="px-4 py-3 font-mono text-[#F1F5F9]">{row.event}</td>
                      <td className="px-4 py-3">
                        <StatusBadge value={row.execution_result} />
                      </td>
                      <td className="px-4 py-3 font-mono text-[#94A3B8]">
                        {new Date(row.timestamp).toISOString().replace("T", " ").slice(0, 19)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/traces/${row.trace_id}`);
                          }}
                          className="rounded border border-[#263449] bg-[#172338] px-2.5 py-1 text-[11px] font-medium text-[#39BDF8] hover:border-[#39BDF8]"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
