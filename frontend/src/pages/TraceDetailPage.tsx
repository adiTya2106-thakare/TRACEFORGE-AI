import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  FileText,
  GitCommitHorizontal,
  PlaySquare,
  Sparkles,
} from "lucide-react";
import { fetchTraceDetail, runInvestigation } from "../api/client";
import { ErrorState, LoadingState } from "../components/EmptyState";
import { StatusBadge } from "../components/StatusBadge";
import { useTraceContext } from "../context/TraceContext";
import type { TraceDetail } from "../types";

export const TraceDetailPage: React.FC = () => {
  const { traceId } = useParams<{ traceId: string }>();
  const navigate = useNavigate();
  const { setSelectedTraceId } = useTraceContext();
  const [trace, setTrace] = useState<TraceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);
  const [runningInv, setRunningInv] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!traceId) return;
    setSelectedTraceId(traceId);
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTraceDetail(traceId);
      setTrace(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load trace details");
    } finally {
      setLoading(false);
    }
  }, [traceId, setSelectedTraceId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleInvestigate = async () => {
    if (!traceId) return;
    setRunningInv(true);
    try {
      await runInvestigation(traceId);
      navigate(`/app/investigations/${encodeURIComponent(traceId)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Investigation failed");
    } finally {
      setRunningInv(false);
    }
  };

  if (loading) return <LoadingState message="Reconstructing trace telemetry..." />;
  if (error || !trace) {
    return <ErrorState message={error || "Trace not found"} onRetry={loadDetail} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D9DCD2] pb-5">
        <div>
          <Link
            to="/app/traces"
            className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[#243D32] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Execution Traces
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-bold text-[#172B23]">{trace.trace_id}</h1>
            <StatusBadge value={trace.execution_result} size="md" />
            <StatusBadge value={trace.status} size="md" />
          </div>
          <p className="mt-1 text-sm text-[#68766D]">
            {trace.instrument} · Bot <span className="font-mono">{trace.bot_id}</span> ·{" "}
            {trace.strategy_name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(`/app/timeline/${trace.trace_id}`)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCD2] bg-white px-3.5 py-2 text-xs font-semibold text-[#172B23] hover:bg-[#E8DFCD]"
          >
            <GitCommitHorizontal className="h-4 w-4 text-[#243D32]" /> Execution Graph
          </button>
          <button
            type="button"
            onClick={() => navigate(`/app/replay/${trace.trace_id}`)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCD2] bg-white px-3.5 py-2 text-xs font-semibold text-[#172B23] hover:bg-[#E8DFCD]"
          >
            <PlaySquare className="h-4 w-4 text-[#243D32]" /> Replay Lab
          </button>
          <button
            type="button"
            onClick={() => navigate(`/app/reports/${trace.trace_id}`)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCD2] bg-white px-3.5 py-2 text-xs font-semibold text-[#172B23] hover:bg-[#E8DFCD]"
          >
            <FileText className="h-4 w-4 text-[#243D32]" /> Forensic Report
          </button>
          <button
            type="button"
            onClick={handleInvestigate}
            disabled={runningInv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#243D32] px-4 py-2 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23] disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {runningInv ? "Investigating..." : "Open Investigation"}
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#D9DCD2] bg-white p-4">
          <div className="font-mono text-[10px] uppercase text-[#68766D]">Expected Intent</div>
          <div className="mt-1 font-mono text-lg font-bold text-[#243D32]">
            {trace.expected_side} {trace.expected_qty} {trace.instrument}
          </div>
          <div className="text-xs text-[#68766D]">
            Expected orders: {trace.expected_order_count}
          </div>
        </div>
        <div className="rounded-xl border border-[#D9DCD2] bg-white p-4">
          <div className="font-mono text-[10px] uppercase text-[#68766D]">Observed Outcome</div>
          <div
            className={`mt-1 font-mono text-lg font-bold ${
              trace.observed_qty !== trace.expected_qty ? "text-[#B85436]" : "text-[#243D32]"
            }`}
          >
            {trace.observed_qty} {trace.instrument}
          </div>
          <div className="text-xs text-[#68766D]">
            Observed orders: {trace.observed_order_count}
          </div>
        </div>
        <div className="rounded-xl border border-[#D9DCD2] bg-white p-4">
          <div className="font-mono text-[10px] uppercase text-[#68766D]">Correlated Events</div>
          <div className="mt-1 font-mono text-lg font-bold text-[#172B23]">
            {trace.events.length} Events
          </div>
          <div className="text-xs text-[#68766D]">
            Webhook deliveries: {trace.webhook_deliveries.length}
          </div>
        </div>
        <div className="rounded-xl border border-[#D9DCD2] bg-white p-4">
          <div className="font-mono text-[10px] uppercase text-[#68766D]">Telemetry Mode</div>
          <div className="mt-1 font-mono text-lg font-bold text-[#172B23]">
            {trace.is_simulated ? "Simulated" : "External Alert"}
          </div>
          <div className="truncate font-mono text-xs text-[#68766D]">
            {trace.started_at}
          </div>
        </div>
      </div>

      {/* Linked Incident Callout */}
      {trace.incidents.length > 0 && (
        <div className="rounded-xl border border-[#B85436]/40 bg-[#B85436]/8 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 text-[#B85436]" />
            <div>
              <div className="font-display text-sm font-semibold text-[#172B23]">
                {trace.incidents[0].title}
              </div>
              <p className="text-xs text-[#68766D]">{trace.incidents[0].summary}</p>
            </div>
          </div>
          <Link
            to={`/app/investigations/${encodeURIComponent(trace.trace_id)}`}
            className="rounded-lg bg-[#B85436] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#9E452A]"
          >
            View Forensic Dossier →
          </Link>
        </div>
      )}

      {/* Webhook Deliveries & Simulated Orders */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#D9DCD2] bg-white overflow-hidden">
          <div className="border-b border-[#D9DCD2] px-5 py-3.5">
            <h3 className="font-display text-sm font-semibold text-[#172B23]">
              Webhook Deliveries ({trace.webhook_deliveries.length})
            </h3>
          </div>
          <div className="divide-y divide-[#E8DFCD]">
            {trace.webhook_deliveries.length === 0 ? (
              <p className="p-5 text-xs text-[#68766D]">No webhook deliveries logged.</p>
            ) : (
              trace.webhook_deliveries.map((wh) => (
                <div key={wh.delivery_id} className="px-5 py-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-[#243D32]">
                      Attempt #{wh.attempt_number} · {wh.delivery_id}
                    </span>
                    <StatusBadge value={wh.status} />
                  </div>
                  <div className="font-mono text-[11px] text-[#68766D]">
                    SHA-256: {wh.payload_hash.slice(0, 28)}... · Ack latency:{" "}
                    {wh.ack_latency_ms ?? "—"} ms · Deduplicated: {wh.deduplicated ? "Yes" : "No"}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#D9DCD2] bg-white overflow-hidden">
          <div className="border-b border-[#D9DCD2] px-5 py-3.5">
            <h3 className="font-display text-sm font-semibold text-[#172B23]">
              Simulated Order Records ({trace.simulated_orders.length})
            </h3>
          </div>
          <div className="divide-y divide-[#E8DFCD]">
            {trace.simulated_orders.length === 0 ? (
              <p className="p-5 text-xs text-[#68766D]">No simulated orders generated.</p>
            ) : (
              trace.simulated_orders.map((ord) => (
                <div key={ord.order_id} className="px-5 py-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-[#172B23]">{ord.order_id}</span>
                    <StatusBadge value={ord.status} />
                  </div>
                  <div className="font-mono text-[11px] text-[#68766D]">
                    {ord.side} {ord.filled_qty}/{ord.requested_qty} {ord.instrument} @{" "}
                    {ord.avg_fill_price ? `$${ord.avg_fill_price}` : "unfilled"}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Expandable Correlated Events Table */}
      <div className="rounded-2xl border border-[#D9DCD2] bg-white overflow-hidden">
        <div className="border-b border-[#D9DCD2] px-5 py-4">
          <h3 className="font-display text-base font-semibold text-[#172B23]">
            Correlated Execution Events ({trace.events.length})
          </h3>
          <p className="text-xs text-[#68766D]">
            Select any event row to expand its sanitized JSON payload and correlation evidence.
          </p>
        </div>
        <div className="divide-y divide-[#E8DFCD]">
          {trace.events.map((ev) => {
            const expanded = expandedEventId === ev.event_id;
            return (
              <div key={ev.event_id} className="px-5 py-3.5">
                <button
                  type="button"
                  onClick={() => setExpandedEventId(expanded ? null : ev.event_id)}
                  className="flex w-full items-center justify-between gap-3 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {expanded ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#243D32]" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#68766D]" />
                    )}
                    <span className="font-mono text-xs font-semibold text-[#243D32]">
                      #{ev.sequence_index} {ev.event_type}
                    </span>
                    <span className="hidden sm:inline font-mono text-[11px] text-[#68766D]">
                      {ev.source}
                    </span>
                    <span className="truncate text-xs text-[#68766D]">{ev.evidence_summary}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden md:inline font-mono text-[11px] text-[#68766D]">
                      {ev.event_timestamp}
                    </span>
                    <StatusBadge value={ev.status} />
                  </div>
                </button>

                {expanded && (
                  <div className="mt-3 rounded-xl border border-[#D9DCD2] bg-[#F4F1E8] p-4 text-xs space-y-2">
                    <div className="flex flex-wrap gap-4 font-mono text-[11px] text-[#172B23]">
                      <span>Event ID: {ev.event_id}</span>
                      <span>Branch: {ev.branch_id}</span>
                      <span>Hash: {ev.payload_hash.slice(0, 24)}...</span>
                      {ev.order_id && <span>Order: {ev.order_id}</span>}
                    </div>
                    <pre className="max-h-60 overflow-auto rounded-lg bg-[#243D32] p-3 font-mono text-[11px] text-[#F4F1E8]">
                      {JSON.stringify(ev.sanitized_payload, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
