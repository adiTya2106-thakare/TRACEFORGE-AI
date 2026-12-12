import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  FileText,
  GitCommitHorizontal,
  PlaySquare,
  SearchCheck,
} from "lucide-react";
import { fetchTraceDetail, runInvestigation } from "../api/client";
import type { TraceDetail } from "../types";
import { ErrorState, LoadingState } from "../components/EmptyState";
import { StatusBadge } from "../components/StatusBadge";

export const TraceDetailPage: React.FC = () => {
  const { traceId } = useParams<{ traceId: string }>();
  const navigate = useNavigate();
  const [trace, setTrace] = useState<TraceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedEvent, setExpandedEvent] = useState<string | null>(null);
  const [investigating, setInvestigating] = useState(false);

  const load = async () => {
    if (!traceId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchTraceDetail(traceId);
      setTrace(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load trace details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [traceId]);

  const handleReinvestigate = async () => {
    if (!traceId) return;
    setInvestigating(true);
    try {
      await runInvestigation(traceId);
      await load();
      navigate(`/investigations/${traceId}`);
    } finally {
      setInvestigating(false);
    }
  };

  if (loading) return <LoadingState message={`Loading unified trace ${traceId}...`} />;
  if (error || !trace) return <ErrorState message={error || "Trace not found."} onRetry={load} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <button
            onClick={() => navigate("/traces")}
            className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-[#94A3B8] hover:text-[#39BDF8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Execution Traces
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-xl font-semibold text-[#39BDF8]">{trace.trace_id}</h1>
            <StatusBadge value={trace.execution_result} size="md" />
            <StatusBadge value={trace.status} size="md" />
            {trace.is_simulated && (
              <span className="rounded border border-[#8B7CFF]/40 bg-[#8B7CFF]/10 px-2 py-0.5 font-mono text-[10px] text-[#8B7CFF]">
                SIMULATED TELEMETRY
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            {trace.instrument} · Bot <span className="font-mono text-[#F1F5F9]">{trace.bot_id}</span> · Strategy {trace.strategy_name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleReinvestigate}
            disabled={investigating}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#39BDF8] px-3 py-1.5 text-xs font-semibold text-[#080D18] hover:bg-[#5ecbfa] disabled:opacity-50"
          >
            <SearchCheck className="h-3.5 w-3.5" />
            <span>{investigating ? "Investigating..." : "Investigation Console"}</span>
          </button>
          <button
            onClick={() => navigate(`/timeline/${trace.trace_id}`)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#263449] bg-[#111B2D] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#39BDF8]/50"
          >
            <GitCommitHorizontal className="h-3.5 w-3.5 text-[#39BDF8]" />
            <span>Timeline</span>
          </button>
          <button
            onClick={() => navigate(`/replay/${trace.trace_id}`)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#263449] bg-[#111B2D] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#8B7CFF]/50"
          >
            <PlaySquare className="h-3.5 w-3.5 text-[#8B7CFF]" />
            <span>Replay Lab</span>
          </button>
          <button
            onClick={() => navigate(`/reports/${trace.trace_id}`)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#263449] bg-[#111B2D] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#22C55E]/50"
          >
            <FileText className="h-3.5 w-3.5 text-[#22C55E]" />
            <span>Forensic Report</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-3.5">
          <div className="text-[11px] uppercase text-[#94A3B8]">Expected Intent</div>
          <div className="mt-1 font-mono text-base font-semibold text-[#22C55E]">
            {trace.expected_side} {trace.expected_qty} {trace.instrument}
          </div>
          <div className="text-xs text-[#94A3B8]">{trace.expected_order_count} expected order</div>
        </div>
        <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-3.5">
          <div className="text-[11px] uppercase text-[#94A3B8]">Observed Exposure</div>
          <div
            className={`mt-1 font-mono text-base font-semibold ${
              trace.observed_qty !== trace.expected_qty ? "text-[#F05252]" : "text-[#22C55E]"
            }`}
          >
            {trace.observed_qty} {trace.instrument}
          </div>
          <div className="text-xs text-[#94A3B8]">{trace.observed_order_count} submitted order(s)</div>
        </div>
        <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-3.5">
          <div className="text-[11px] uppercase text-[#94A3B8]">Webhook Deliveries / Orders</div>
          <div className="mt-1 font-mono text-base font-semibold text-[#F1F5F9]">
            {trace.webhook_deliveries.length} WH · {trace.simulated_orders.length} Ord
          </div>
          <div className="text-xs text-[#94A3B8]">{trace.event_count} total events</div>
        </div>
        <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-3.5">
          <div className="text-[11px] uppercase text-[#94A3B8]">Fault Classification</div>
          <div className="mt-1 font-mono text-base font-semibold text-[#39BDF8]">
            {trace.latest_investigation?.fault_domain || "NOT INVESTIGATED"}
          </div>
          <div className="text-xs text-[#94A3B8]">
            Strength: {trace.latest_investigation?.evidence_strength || "—"}
          </div>
        </div>
      </div>

      {/* Persisted Webhook Deliveries & Simulated Orders */}
      {(trace.webhook_deliveries.length > 0 || trace.simulated_orders.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-[#263449] bg-[#111B2D] overflow-hidden">
            <div className="border-b border-[#263449] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              Webhook Deliveries ({trace.webhook_deliveries.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#263449] bg-[#0B1220] text-[#94A3B8]">
                  <tr>
                    <th className="px-3 py-2">Attempt</th>
                    <th className="px-3 py-2">Event ID</th>
                    <th className="px-3 py-2">SHA-256 Fingerprint</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#263449]">
                  {trace.webhook_deliveries.map((wh) => (
                    <tr key={wh.delivery_id}>
                      <td className="px-3 py-2 font-mono">#{wh.attempt_number}</td>
                      <td className="px-3 py-2 font-mono text-[#39BDF8]">{wh.event_id}</td>
                      <td className="px-3 py-2 font-mono text-[#94A3B8]">{wh.payload_hash.slice(0, 16)}…</td>
                      <td className="px-3 py-2"><StatusBadge value={wh.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-lg border border-[#263449] bg-[#111B2D] overflow-hidden">
            <div className="border-b border-[#263449] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              Simulated Orders ({trace.simulated_orders.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#263449] bg-[#0B1220] text-[#94A3B8]">
                  <tr>
                    <th className="px-3 py-2">Order ID</th>
                    <th className="px-3 py-2">Side</th>
                    <th className="px-3 py-2">Req / Fill</th>
                    <th className="px-3 py-2">Avg Price</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#263449]">
                  {trace.simulated_orders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-4 text-center text-[#94A3B8]">
                        No simulated orders submitted (blocked pre-submission).
                      </td>
                    </tr>
                  ) : (
                    trace.simulated_orders.map((ord) => (
                      <tr key={ord.order_id}>
                        <td className="px-3 py-2 font-mono text-[#39BDF8]">{ord.order_id}</td>
                        <td className="px-3 py-2 font-mono">{ord.side}</td>
                        <td className="px-3 py-2 font-mono">{ord.requested_qty} / {ord.filled_qty}</td>
                        <td className="px-3 py-2 font-mono text-[#94A3B8]">{ord.avg_fill_price ?? "—"}</td>
                        <td className="px-3 py-2"><StatusBadge value={ord.status} /></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Correlated Events Table */}
      <div className="rounded-lg border border-[#263449] bg-[#111B2D] overflow-hidden">
        <div className="border-b border-[#263449] px-4 py-3">
          <h2 className="text-sm font-semibold text-[#F1F5F9]">
            Correlated Execution Event Stream ({trace.events.length})
          </h2>
          <p className="text-xs text-[#94A3B8]">
            Click any row to inspect sanitized payload, SHA-256 digest, and correlation metadata. Sensitive credentials are redacted.
          </p>
        </div>

        <div className="divide-y divide-[#263449]">
          {trace.events.map((ev) => {
            const isOpen = expandedEvent === ev.event_id;
            return (
              <div key={ev.event_id} className="bg-[#111B2D]">
                <div
                  onClick={() => setExpandedEvent(isOpen ? null : ev.event_id)}
                  className="grid grid-cols-12 items-center gap-2 px-4 py-3 text-xs cursor-pointer hover:bg-[#172338]/70"
                >
                  <div className="col-span-3 sm:col-span-2 flex items-center gap-1.5 font-mono text-[#94A3B8]">
                    {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                    <span>#{ev.sequence_index}</span>
                    <span className="text-[#39BDF8]">{ev.event_id}</span>
                  </div>
                  <div className="col-span-4 sm:col-span-3 font-semibold text-[#F1F5F9]">
                    {ev.event_type}
                  </div>
                  <div className="hidden sm:block sm:col-span-2 text-[#94A3B8]">{ev.source}</div>
                  <div className="col-span-3 sm:col-span-2">
                    <StatusBadge value={ev.status} />
                  </div>
                  <div className="col-span-2 sm:col-span-3 text-right font-mono text-[11px] text-[#94A3B8]">
                    {new Date(ev.event_timestamp).toISOString().replace("T", " ").slice(0, 23)} UTC
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-[#263449] bg-[#0B1220] px-6 py-4 text-xs space-y-3">
                    <div className="text-[#F1F5F9]">{ev.evidence_summary}</div>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      <div>
                        <span className="text-[#94A3B8]">SHA-256 Payload Hash:</span>
                        <div className="mt-0.5 font-mono text-[11px] text-[#39BDF8] break-all">
                          {ev.payload_hash}
                        </div>
                      </div>
                      <div>
                        <span className="text-[#94A3B8]">Order ID / Branch / Precision:</span>
                        <div className="mt-0.5 font-mono text-[11px] text-[#F1F5F9]">
                          {ev.order_id || "—"} · {ev.branch_id} · {ev.timestamp_precision}
                          {ev.is_simulated_timestamp ? " [SIMULATED]" : ""}
                        </div>
                      </div>
                      <div>
                        <span className="text-[#94A3B8]">Related Event IDs:</span>
                        <div className="mt-0.5 font-mono text-[11px] text-[#F1F5F9]">
                          {ev.related_event_ids.length > 0 ? ev.related_event_ids.join(", ") : "—"}
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div>
                        <div className="mb-1 text-[11px] uppercase text-[#94A3B8]">Sanitized Payload</div>
                        <pre className="rounded border border-[#263449] bg-[#080D18] p-2.5 font-mono text-[11px] text-[#F1F5F9] overflow-x-auto">
                          {JSON.stringify(ev.sanitized_payload, null, 2)}
                        </pre>
                      </div>
                      <div>
                        <div className="mb-1 text-[11px] uppercase text-[#94A3B8]">Correlation Metadata</div>
                        <pre className="rounded border border-[#263449] bg-[#080D18] p-2.5 font-mono text-[11px] text-[#F1F5F9] overflow-x-auto">
                          {JSON.stringify(ev.correlation_info, null, 2)}
                        </pre>
                      </div>
                    </div>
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
