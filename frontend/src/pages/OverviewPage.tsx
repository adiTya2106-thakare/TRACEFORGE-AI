import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  CandlestickChart,
  CopyCheck,
  Database,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Timer,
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
import {
  fetchDashboardSummary,
  fetchDeltaValueCase,
  fetchMarketSnapshot,
  loadDemoScenarios,
  resetDemoScenarios,
} from "../api/client";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState, ErrorState, LoadingState } from "../components/EmptyState";
import { MetricCard } from "../components/MetricCard";
import { StatusBadge } from "../components/StatusBadge";
import { useTraceContext } from "../context/TraceContext";
import type { DashboardSummary, DeltaValueResponse, MarketSnapshotResponse } from "../types";

const CHART_COLORS = ["#243D32", "#B85436", "#C27D1A", "#68766D", "#3B6251"];

export const OverviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { setSelectedTraceId, health, liveTickers, refreshChrome } = useTraceContext();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [btcSnap, setBtcSnap] = useState<MarketSnapshotResponse | null>(null);
  const [deltaValue, setDeltaValue] = useState<DeltaValueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busyDemo, setBusyDemo] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [summary, market, dv] = await Promise.all([
        fetchDashboardSummary(),
        fetchMarketSnapshot("BTCUSD", false).catch(() => null),
        fetchDeltaValueCase().catch(() => null),
      ]);
      setData(summary);
      setBtcSnap(market);
      setDeltaValue(dv);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard telemetry");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const handler = () => loadData();
    window.addEventListener("traceforge:refresh", handler);
    return () => window.removeEventListener("traceforge:refresh", handler);
  }, [loadData]);

  const handleLoadDemo = async () => {
    setBusyDemo(true);
    setActionMsg(null);
    try {
      const res = await loadDemoScenarios(false);
      setActionMsg(
        `Loaded ${res.total_traces} execution traces and ${res.total_incidents} tracked incidents into SQLite.`
      );
      await loadData();
      await refreshChrome();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load demo scenarios");
    } finally {
      setBusyDemo(false);
    }
  };

  const handleResetDemo = async () => {
    setBusyDemo(true);
    setActionMsg(null);
    try {
      await resetDemoScenarios();
      setConfirmReset(false);
      setActionMsg("Demo database cleared. Click 'Load Demo Scenarios' to repopulate.");
      await loadData();
      await refreshChrome();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reset database");
    } finally {
      setBusyDemo(false);
    }
  };

  if (loading) return <LoadingState message="Loading studio telemetry from SQLite..." />;
  if (error) return <ErrorState message={error} onRetry={loadData} />;
  if (!data) return null;

  const { metrics, featured_incident } = data;
  const btcLive = liveTickers["BTCUSD"];
  const btcPrice = btcLive?.mark_price ?? btcLive?.close ?? btcSnap?.last_price;
  const isMarketLive = Boolean(btcLive || (btcSnap?.available && btcSnap?.is_live));

  const openTrace = (traceId: string) => {
    setSelectedTraceId(traceId);
    navigate(`/app/traces/${encodeURIComponent(traceId)}`);
  };

  return (
    <div className="space-y-6">
      {/* Editorial Header */}
      <div className="flex flex-col gap-4 border-b border-[#D9DCD2] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B85436]">
            Studio Command Centre
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#172B23]">
            Execution Intelligence Overview
          </h1>
          <p className="mt-1 text-sm text-[#68766D]">
            Database-backed telemetry across TradingView webhooks, bot execution flows, forensic
            investigations, and live Delta Exchange market context.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/app/demo"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#243D32] bg-[#E8DFCD] px-3.5 py-2 text-xs font-semibold text-[#172B23] hover:bg-[#DDD1BA]"
          >
            <Award className="h-3.5 w-3.5 text-[#B85436]" />
            Judge Demo
          </Link>
          <button
            type="button"
            onClick={handleLoadDemo}
            disabled={busyDemo}
            className="rounded-lg bg-[#243D32] px-4 py-2 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23] disabled:opacity-50"
          >
            {busyDemo ? "Working..." : "Load Demo Scenarios"}
          </button>
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            disabled={busyDemo}
            className="rounded-lg border border-[#B85436]/40 bg-white px-3.5 py-2 text-xs font-medium text-[#B85436] hover:bg-[#B85436]/10"
          >
            Reset Data
          </button>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1 rounded-lg border border-[#D9DCD2] bg-white px-3 py-2 text-xs font-medium text-[#172B23] hover:bg-[#E8DFCD]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Live Status Strip */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Link
          to="/app/markets"
          className="flex items-center justify-between rounded-xl border border-[#D9DCD2] bg-white px-4 py-3 hover:border-[#243D32]"
        >
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-[#243D32] p-2 text-[#D8F36A]">
              <CandlestickChart className="h-4 w-4" />
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#68766D]">
                Delta India Market Context
              </div>
              <div className="font-mono text-sm font-semibold text-[#172B23]">
                BTCUSD {btcPrice ? `$${btcPrice.toLocaleString()}` : "Checking..."}
              </div>
            </div>
          </div>
          <StatusBadge value={isMarketLive ? "LIVE" : "DISCONNECTED"} />
        </Link>

        <Link
          to="/app/settings"
          className="flex items-center justify-between rounded-xl border border-[#D9DCD2] bg-white px-4 py-3 hover:border-[#243D32]"
        >
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-[#E8DFCD] p-2 text-[#243D32]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#68766D]">
                AI Forensic Engine
              </div>
              <div className="text-sm font-semibold text-[#172B23]">
                {health?.ai_status === "gemini_ready"
                  ? `Gemini (${health.gemini_model})`
                  : "Deterministic Rules Mode"}
              </div>
            </div>
          </div>
          <StatusBadge value={health?.ai_status === "gemini_ready" ? "ACTIVE" : "WARNING"} />
        </Link>

        <Link
          to="/app/integrations"
          className="flex items-center justify-between rounded-xl border border-[#D9DCD2] bg-white px-4 py-3 hover:border-[#243D32]"
        >
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-[#F4F1E8] p-2 text-[#243D32] border border-[#D9DCD2]">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#68766D]">
                SQLite Persistence
              </div>
              <div className="text-sm font-semibold text-[#172B23]">
                {metrics.total_execution_traces} Stored Traces · {metrics.total_incidents} Incidents
              </div>
            </div>
          </div>
          <StatusBadge value={health?.database_connected ? "HEALTHY" : "OFFLINE"} />
        </Link>
      </div>

      {actionMsg && (
        <div className="rounded-xl border border-[#243D32]/30 bg-[#D8F36A]/45 px-4 py-2.5 text-xs font-medium text-[#172B23]">
          {actionMsg}
        </div>
      )}

      {metrics.total_execution_traces === 0 ? (
        <EmptyState
          title="No Execution Traces Stored Yet"
          description="Load the synthetic Delta AlgoHub incident suite or launch a live simulation in Scenario Lab to populate traces, timelines, and investigations."
          actionLabel="Load Demo Scenarios"
          onAction={handleLoadDemo}
        />
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <MetricCard
              label="Total Traces"
              value={metrics.total_execution_traces}
              subtext="Correlated records"
              icon={Activity}
              tone="forest"
              onClick={() => navigate("/app/traces")}
            />
            <MetricCard
              label="Total Incidents"
              value={metrics.total_incidents}
              subtext="Flagged anomalies"
              icon={AlertTriangle}
              tone="warning"
              onClick={() => navigate("/app/investigations")}
            />
            <MetricCard
              label="Pending Review"
              value={metrics.open_investigations}
              subtext="Awaiting sign-off"
              icon={Timer}
              tone="default"
              onClick={() => navigate("/app/investigations")}
            />
            <MetricCard
              label="Duplicate Alerts"
              value={metrics.duplicate_execution_alerts}
              subtext="Double-order risk"
              icon={CopyCheck}
              tone="copper"
              onClick={() => navigate("/app/investigations?category=DUPLICATE_EXECUTION")}
            />
            <MetricCard
              label="Auth Failures"
              value={metrics.authentication_failures}
              subtext="Signature / key errors"
              icon={ShieldAlert}
              tone="copper"
              onClick={() => navigate("/app/investigations?category=AUTH")}
            />
            <MetricCard
              label="Rate-Limit Events"
              value={metrics.rate_limit_events}
              subtext="HTTP 429 throttles"
              icon={AlertTriangle}
              tone="warning"
              onClick={() => navigate("/app/investigations?category=EXCHANGE")}
            />
          </div>

          {/* Asymmetric Feature Dossier + Activity Breakdown */}
          {featured_incident && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-7 rounded-2xl border border-[#B85436]/35 bg-[#243D32] p-6 text-[#F4F1E8]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#B85436] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white">
                      Featured Dossier
                    </span>
                    <span className="font-mono text-xs text-[#D8F36A]">
                      {featured_incident.trace_id}
                    </span>
                  </div>
                  <StatusBadge value={featured_incident.severity} />
                </div>

                <h2 className="mt-3 font-display text-2xl font-bold text-white">
                  {featured_incident.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#DCE4DF]">
                  {featured_incident.summary}
                </p>

                <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[#172B23] p-4 sm:grid-cols-4">
                  <div>
                    <div className="font-mono text-[10px] uppercase text-[#9EB2A7]">Intended</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-[#D8F36A]">
                      2.0 BTC-PERP
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[10px] uppercase text-[#9EB2A7]">Observed</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-[#B85436]">
                      4.0 BTC-PERP
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[10px] uppercase text-[#9EB2A7]">Domain</div>
                    <div
                      className="mt-0.5 truncate font-mono text-xs font-semibold text-white"
                      title={featured_incident.category}
                    >
                      {featured_incident.category}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[10px] uppercase text-[#9EB2A7]">Bot</div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-white truncate">
                      {featured_incident.bot_id}
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTraceId(featured_incident.trace_id);
                      navigate(`/app/investigations/${featured_incident.trace_id}`);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D8F36A] px-4 py-2 text-xs font-bold text-[#172B23] hover:bg-[#cbe854]"
                  >
                    Open Forensic Investigation
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTraceId(featured_incident.trace_id);
                      navigate(`/app/timeline/${featured_incident.trace_id}`);
                    }}
                    className="rounded-lg border border-[#345446] bg-[#172B23] px-3.5 py-2 text-xs font-medium text-[#F4F1E8] hover:border-[#D8F36A]"
                  >
                    Execution Graph
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTraceId(featured_incident.trace_id);
                      navigate(`/app/replay/${featured_incident.trace_id}`);
                    }}
                    className="rounded-lg border border-[#345446] bg-[#172B23] px-3.5 py-2 text-xs font-medium text-[#F4F1E8] hover:border-[#D8F36A]"
                  >
                    Counterfactual Replay
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTraceId(featured_incident.trace_id);
                      navigate(`/app/reports/${featured_incident.trace_id}`);
                    }}
                    className="rounded-lg border border-[#345446] bg-[#172B23] px-3.5 py-2 text-xs font-medium text-[#F4F1E8] hover:border-[#D8F36A]"
                  >
                    Incident Report
                  </button>
                </div>
              </div>

              {/* Fault Domain Distribution Chart */}
              <div className="lg:col-span-5 rounded-2xl border border-[#D9DCD2] bg-white p-6">
                <h3 className="font-display text-base font-semibold text-[#172B23]">
                  Fault Domain Breakdown
                </h3>
                <p className="text-xs text-[#68766D]">
                  Click a bar to filter matching investigations
                </p>
                <div className="mt-4 h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.category_distribution}
                      onClick={(state) => {
                        const cat = state?.activeLabel;
                        if (cat) navigate(`/app/investigations?category=${encodeURIComponent(String(cat))}`);
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E8DFCD" />
                      <XAxis dataKey="category" stroke="#68766D" fontSize={11} />
                      <YAxis stroke="#68766D" fontSize={11} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#FFFFFF",
                          borderColor: "#D9DCD2",
                          color: "#172B23",
                          borderRadius: 8,
                        }}
                      />
                      <Bar dataKey="count" radius={[6, 6, 0, 0]} cursor="pointer">
                        {data.category_distribution.map((entry, idx) => (
                          <Cell
                            key={entry.category}
                            fill={CHART_COLORS[idx % CHART_COLORS.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* Event Timeline & Severity Charts */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#D9DCD2] bg-white p-6">
              <h3 className="font-display text-base font-semibold text-[#172B23]">
                Execution Events &amp; Anomalies Over Time
              </h3>
              <p className="text-xs text-[#68766D]">
                Stored telemetry events compared against anomalous events
              </p>
              <div className="mt-4 h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.events_over_time}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E8DFCD" />
                    <XAxis dataKey="time" stroke="#68766D" fontSize={11} />
                    <YAxis stroke="#68766D" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#D9DCD2",
                        color: "#172B23",
                        borderRadius: 8,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="events"
                      stroke="#243D32"
                      fill="#243D32"
                      fillOpacity={0.14}
                      name="Total Events"
                    />
                    <Area
                      type="monotone"
                      dataKey="anomalies"
                      stroke="#B85436"
                      fill="#B85436"
                      fillOpacity={0.2}
                      name="Anomalous"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-[#D9DCD2] bg-white p-6">
              <h3 className="font-display text-base font-semibold text-[#172B23]">
                Incident Severity Distribution
              </h3>
              <p className="text-xs text-[#68766D]">
                Computed directly from classified incident rows
              </p>
              <div className="mt-4 h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.severity_distribution} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#E8DFCD" />
                    <XAxis type="number" stroke="#68766D" fontSize={11} allowDecimals={false} />
                    <YAxis type="category" dataKey="severity" stroke="#68766D" fontSize={11} width={80} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#D9DCD2",
                        color: "#172B23",
                        borderRadius: 8,
                      }}
                    />
                    <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                      {data.severity_distribution.map((entry) => (
                        <Cell
                          key={entry.severity}
                          fill={
                            entry.severity === "CRITICAL"
                              ? "#B85436"
                              : entry.severity === "HIGH"
                                ? "#C27D1A"
                                : "#243D32"
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Value for Delta Exchange Impact Card */}
          {deltaValue && (
            <div className="rounded-2xl border border-[#243D32]/25 bg-[#E8DFCD]/70 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B85436]">
                    Value for Delta Exchange AlgoHub
                  </div>
                  <h3 className="mt-0.5 font-display text-xl font-bold text-[#172B23]">
                    Quantified Exposure &amp; Retention Impact
                  </h3>
                  <p className="text-xs text-[#68766D]">{deltaValue.methodology_note}</p>
                </div>
                <Link
                  to="/app/guard"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#243D32] px-4 py-2 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23]"
                >
                  Open Live Signal Guard <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 font-mono">
                <div className="rounded-xl border border-[#D9DCD2] bg-white p-3.5">
                  <div className="text-[10px] uppercase text-[#68766D]">
                    Protected Notional Exposure
                  </div>
                  <div className="mt-1 text-xl font-bold text-[#243D32]">
                    ${deltaValue.protected_notional_usd.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-[#68766D]">
                    {deltaValue.excess_units_detected_or_blocked} units @ $
                    {deltaValue.live_btc_reference_price.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl border border-[#D9DCD2] bg-white p-3.5">
                  <div className="text-[10px] uppercase text-[#68766D]">
                    Duplicate Orders Caught
                  </div>
                  <div className="mt-1 text-xl font-bold text-[#B85436]">
                    {deltaValue.duplicate_orders_flagged_or_blocked}
                  </div>
                  <div className="text-[11px] text-[#68766D]">Phantom fills prevented/flagged</div>
                </div>
                <div className="rounded-xl border border-[#D9DCD2] bg-white p-3.5">
                  <div className="text-[10px] uppercase text-[#68766D]">
                    Auth &amp; 429 Diagnosed
                  </div>
                  <div className="mt-1 text-xl font-bold text-[#172B23]">
                    {deltaValue.auth_and_ratelimit_diagnostics}
                  </div>
                  <div className="text-[11px] text-[#68766D]">Faster TradingView onboarding</div>
                </div>
                <div className="rounded-xl border border-[#D9DCD2] bg-white p-3.5">
                  <div className="text-[10px] uppercase text-[#68766D]">
                    Slippage / Fee Buffer
                  </div>
                  <div className="mt-1 text-xl font-bold text-[#243D32]">
                    ${deltaValue.estimated_slippage_cost_avoided_usd.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-[#68766D]">
                    Thin-book resizes: {deltaValue.thin_book_resizes}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {deltaValue.delta_value_pillars.map((pil) => (
                  <div key={pil.title} className="rounded-xl border border-[#D9DCD2] bg-white p-3.5">
                    <div className="font-display text-sm font-bold text-[#243D32]">{pil.title}</div>
                    <p className="mt-1 text-xs leading-relaxed text-[#68766D]">{pil.impact}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent Activity Table */}
          <div className="rounded-2xl border border-[#D9DCD2] bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#D9DCD2] px-6 py-4">
              <div>
                <h3 className="font-display text-base font-semibold text-[#172B23]">
                  Recent Execution Activity
                </h3>
                <p className="text-xs text-[#68766D]">Latest correlated traces stored in SQLite</p>
              </div>
              <Link
                to="/app/traces"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#243D32] hover:underline"
              >
                Explore All Traces <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F4F1E8] font-mono text-[11px] uppercase tracking-wider text-[#68766D]">
                  <tr>
                    <th className="px-5 py-3">Trace ID</th>
                    <th className="px-5 py-3">Instrument</th>
                    <th className="px-5 py-3">Bot</th>
                    <th className="px-5 py-3">Outcome</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8DFCD]">
                  {data.recent_activity.map((row) => (
                    <tr
                      key={row.trace_id}
                      onClick={() => openTrace(row.trace_id)}
                      className="cursor-pointer transition-colors hover:bg-[#F4F1E8]/70"
                    >
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#243D32]">
                        {row.trace_id}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-[#172B23]">
                        {row.instrument}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#68766D]">{row.bot_id}</td>
                      <td className="px-5 py-3.5">
                        <StatusBadge value={row.execution_result} />
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge value={row.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openTrace(row.trace_id);
                          }}
                          className="font-mono text-xs font-semibold text-[#243D32] hover:underline"
                        >
                          Inspect →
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

      <ConfirmDialog
        open={confirmReset}
        title="Reset Demo Database?"
        description="This permanently removes all stored demo traces, events, investigations, replay sessions, and forensic reports from the local SQLite database."
        confirmLabel="Confirm Reset"
        busy={busyDemo}
        onConfirm={handleResetDemo}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
};
