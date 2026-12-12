import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  GitBranch,
  PlaySquare,
  SearchCheck,
} from "lucide-react";
import { fetchTraces, fetchTraceTimeline } from "../api/client";
import type { TimelineResponse, TraceSummary } from "../types";
import { EmptyState, ErrorState, LoadingState } from "../components/EmptyState";
import { StatusBadge } from "../components/StatusBadge";

export const TimelineExplorerPage: React.FC = () => {
  const { traceId } = useParams<{ traceId?: string }>();
  const navigate = useNavigate();

  const [traces, setTraces] = useState<TraceSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>(traceId || "");
  const [timeline, setTimeline] = useState<TimelineResponse | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetchTraces({ page: 1, page_size: 50 });
        setTraces(res.items);
        if (!traceId && res.items.length > 0) {
          const featured =
            res.items.find((t) => t.trace_id === "trc_delta_phantom01") || res.items[0];
          setSelectedId(featured.trace_id);
        } else if (traceId) {
          setSelectedId(traceId);
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to list traces.");
        setLoading(false);
      }
    })();
  }, [traceId]);

  useEffect(() => {
    if (!selectedId) {
      if (traces.length === 0) setLoading(false);
      return;
    }
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const tl = await fetchTraceTimeline(selectedId);
        setTimeline(tl);
        if (tl.first_deviation_event_id) {
          setExpanded({ [tl.first_deviation_event_id]: true });
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to reconstruct timeline.");
      } finally {
        setLoading(false);
      }
    })();
  }, [selectedId]);

  const toggleNode = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const selectAndScrollToNode = (eventId: string) => {
    setExpanded((prev) => ({ ...prev, [eventId]: true }));
    const el = document.getElementById(`timeline-node-${eventId}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  if (loading) return <LoadingState message="Reconstructing chronological execution timeline..." />;
  if (error) return <ErrorState message={error} />;

  if (traces.length === 0) {
    return (
      <EmptyState
        title="No Traces Available for Timeline"
        description="Load demo scenarios on the Overview page to inspect reconstructed execution timelines."
        actionLabel="Go to Overview"
        onAction={() => navigate("/")}
      />
    );
  }

  const nodeDotColor = (status: string, isDeviation: boolean) => {
    if (isDeviation || status === "ERROR" || status === "FAILED") return "bg-[#F05252] border-[#F05252]";
    if (status === "WARNING" || status === "DELAYED" || status === "DUPLICATE")
      return "bg-[#F5B942] border-[#F5B942]";
    return "bg-[#22C55E] border-[#22C55E]";
  };

  const flowNodeStyle = (status: string, isDeviation: boolean) => {
    if (isDeviation || status === "ERROR" || status === "FAILED")
      return "border-[#F05252] bg-[#F05252]/10 text-[#F1F5F9]";
    if (status === "WARNING" || status === "DELAYED" || status === "DUPLICATE")
      return "border-[#F5B942] bg-[#F5B942]/10 text-[#F1F5F9]";
    if (status === "DEDUPLICATED")
      return "border-[#8B7CFF] bg-[#8B7CFF]/15 text-[#F1F5F9]";
    return "border-[#22C55E]/50 bg-[#172338] text-[#F1F5F9]";
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">
            Execution Timeline Explorer
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Visual execution flow, branching retry lanes, stored timestamp precision, and integrity anomaly detection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select trace for timeline"
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              navigate(`/timeline/${e.target.value}`);
            }}
            className="rounded-md border border-[#263449] bg-[#111B2D] px-3 py-1.5 font-mono text-xs text-[#39BDF8]"
          >
            {traces.map((t) => (
              <option key={t.trace_id} value={t.trace_id}>
                {t.trace_id} — {t.instrument} ({t.execution_result})
              </option>
            ))}
          </select>

          {selectedId && (
            <>
              <button
                onClick={() => navigate(`/investigations/${selectedId}`)}
                className="inline-flex items-center gap-1 rounded-md border border-[#263449] bg-[#111B2D] px-2.5 py-1.5 text-xs text-[#F1F5F9] hover:border-[#39BDF8]"
              >
                <SearchCheck className="h-3.5 w-3.5 text-[#39BDF8]" /> Investigate
              </button>
              <button
                onClick={() => navigate(`/replay/${selectedId}`)}
                className="inline-flex items-center gap-1 rounded-md border border-[#263449] bg-[#111B2D] px-2.5 py-1.5 text-xs text-[#F1F5F9] hover:border-[#8B7CFF]"
              >
                <PlaySquare className="h-3.5 w-3.5 text-[#8B7CFF]" /> Replay
              </button>
              <button
                onClick={() => navigate(`/reports/${selectedId}`)}
                className="inline-flex items-center gap-1 rounded-md bg-[#39BDF8] px-2.5 py-1.5 text-xs font-semibold text-[#080D18]"
              >
                <FileText className="h-3.5 w-3.5" /> Report
              </button>
            </>
          )}
        </div>
      </div>

      {timeline && (
        <>
          {/* Summary Banner */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-3">
              <div className="text-[10px] uppercase text-[#94A3B8]">Trace ID</div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#39BDF8]">
                {timeline.trace_id}
              </div>
            </div>
            <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-3">
              <div className="text-[10px] uppercase text-[#94A3B8]">Instrument / Bot</div>
              <div className="mt-1 text-sm font-medium text-[#F1F5F9]">
                {timeline.instrument} · <span className="font-mono text-[#94A3B8]">{timeline.bot_id}</span>
              </div>
            </div>
            <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-3">
              <div className="text-[10px] uppercase text-[#94A3B8]">Total Elapsed Span</div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#F1F5F9]">
                {timeline.total_duration_ms !== null ? `${timeline.total_duration_ms.toFixed(0)} ms` : "—"} ({timeline.total_events} events)
              </div>
            </div>
            <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-3">
              <div className="text-[10px] uppercase text-[#94A3B8]">Execution Paths</div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#8B7CFF]">
                {timeline.has_branching ? `${timeline.branches.length} Branching Paths` : "Single Linear Path"}
              </div>
            </div>
          </div>

          {/* Visual Execution Flow & Branching Diagram */}
          <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#39BDF8]">
                <GitBranch className="h-4 w-4" />
                <span>Visual Execution Flow Diagram (Click any node to inspect)</span>
              </div>
              {timeline.has_branching && (
                <span className="rounded border border-[#F05252]/40 bg-[#F05252]/10 px-2 py-0.5 font-mono text-[10px] text-[#F05252]">
                  BRANCHING DETECTED: {timeline.branches.join(" ⇄ ")}
                </span>
              )}
            </div>

            <div className="space-y-3 overflow-x-auto pb-1">
              {timeline.branches.map((branchName) => {
                const branchNodes = timeline.events.filter((e) => (e.branch_id || "main") === branchName);
                return (
                  <div key={branchName} className="rounded border border-[#263449] bg-[#0B1220] p-3">
                    <div className="mb-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          branchName === "main" ? "bg-[#39BDF8]" : "bg-[#F05252]"
                        }`}
                      />
                      <span>Path: {branchName === "main" ? "Main Execution Lane" : `Branch (${branchName})`}</span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
                      {branchNodes.map((n, idx) => (
                        <React.Fragment key={n.event_id}>
                          <button
                            type="button"
                            onClick={() => selectAndScrollToNode(n.event_id)}
                            className={`rounded border px-2.5 py-1.5 text-left text-[11px] shrink-0 transition-transform hover:scale-[1.02] ${flowNodeStyle(
                              n.status,
                              n.is_deviation_point
                            )}`}
                          >
                            <div className="font-mono text-[10px] text-[#94A3B8]">
                              #{n.sequence_index} · {n.source}
                            </div>
                            <div className="font-semibold">{n.event_type}</div>
                            {n.order_id && (
                              <div className="font-mono text-[10px] text-[#39BDF8]">{n.order_id}</div>
                            )}
                          </button>
                          {idx < branchNodes.length - 1 && (
                            <span className="text-[#94A3B8] font-mono text-xs shrink-0">→</span>
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Integrity Warnings */}
          {timeline.warnings.length > 0 && (
            <div className="rounded-lg border border-[#F5B942]/40 bg-[#F5B942]/5 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F5B942]">
                <AlertTriangle className="h-4 w-4" />
                <span>Timeline Integrity & Latency Warnings ({timeline.warnings.length})</span>
              </div>
              <ul className="space-y-1.5 text-xs text-[#F1F5F9]">
                {timeline.warnings.map((w, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="rounded bg-[#F5B942]/20 px-1.5 py-0.5 font-mono text-[10px] text-[#F5B942]">
                      {w.code}
                    </span>
                    <span>{w.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Connected Vertical Forensic Timeline */}
          <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-5">
            <div className="relative pl-7 space-y-4">
              <div className="absolute left-3 top-2 bottom-2 w-px bg-[#263449]" />

              {timeline.events.map((node, index) => {
                const isOpen = !!expanded[node.event_id];
                return (
                  <div key={node.event_id} id={`timeline-node-${node.event_id}`} className="relative">
                    <span
                      className={`absolute -left-[22px] top-4 h-3.5 w-3.5 rounded-full border-2 ring-4 ring-[#111B2D] ${nodeDotColor(
                        node.status,
                        node.is_deviation_point
                      )}`}
                    />

                    <div
                      className={`rounded-lg border transition-colors ${
                        node.is_deviation_point
                          ? "border-[#F05252]/60 bg-[#F05252]/5"
                          : "border-[#263449] bg-[#172338]/50"
                      }`}
                    >
                      <div
                        onClick={() => toggleNode(node.event_id)}
                        className="flex flex-col gap-2 p-3.5 cursor-pointer sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="mt-0.5 text-[#94A3B8]">
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs text-[#94A3B8]">#{index + 1}</span>
                              <span className="text-sm font-semibold text-[#F1F5F9]">
                                {node.event_type}
                              </span>
                              <StatusBadge value={node.status} />
                              {node.branch_id !== "main" && (
                                <span className="rounded border border-[#8B7CFF]/40 bg-[#8B7CFF]/15 px-1.5 py-0.5 font-mono text-[10px] text-[#8B7CFF]">
                                  {node.branch_id}
                                </span>
                              )}
                              {node.is_deviation_point && (
                                <span className="rounded bg-[#F05252]/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#F05252]">
                                  DEVIATION POINT
                                </span>
                              )}
                              {node.order_id && (
                                <span className="rounded border border-[#263449] bg-[#0B1220] px-1.5 py-0.5 font-mono text-[10px] text-[#39BDF8]">
                                  {node.order_id}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs text-[#94A3B8]">{node.evidence_summary}</p>
                            {node.deviation_reason && (
                              <p className="mt-1 text-xs font-medium text-[#F05252]">
                                {node.deviation_reason}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="text-left sm:text-right shrink-0 pl-6 sm:pl-0">
                          <div className="font-mono text-xs text-[#F1F5F9]">{node.utc_display}</div>
                          <div className="mt-0.5 flex items-center sm:justify-end gap-2 font-mono text-[11px] text-[#94A3B8]">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              +{node.elapsed_from_prev_ms?.toFixed(0) ?? 0} ms
                            </span>
                            <span>·</span>
                            <span>{node.source}</span>
                            {node.is_simulated_timestamp && (
                              <span className="text-[#8B7CFF]">[SIM]</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="border-t border-[#263449] bg-[#0B1220] p-4 text-xs space-y-3">
                          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                            <div>
                              <span className="text-[#94A3B8]">Event ID:</span>{" "}
                              <span className="font-mono text-[#39BDF8]">{node.event_id}</span>
                            </div>
                            <div>
                              <span className="text-[#94A3B8]">Precision:</span>{" "}
                              <span className="font-mono text-[#F1F5F9]">
                                {node.timestamp_precision} ({node.is_simulated_timestamp ? "Simulated" : "Recorded"})
                              </span>
                            </div>
                            <div>
                              <span className="text-[#94A3B8]">Cumulative Offset:</span>{" "}
                              <span className="font-mono text-[#F1F5F9]">
                                +{node.elapsed_from_start_ms?.toFixed(0)} ms
                              </span>
                            </div>
                          </div>

                          <div>
                            <div className="text-[11px] uppercase text-[#94A3B8] mb-1">
                              SHA-256 Payload Digest
                            </div>
                            <div className="font-mono text-[11px] text-[#39BDF8] break-all">
                              {node.payload_hash}
                            </div>
                          </div>

                          <div>
                            <div className="text-[11px] uppercase text-[#94A3B8] mb-1">
                              Sanitized Event Payload
                            </div>
                            <pre className="rounded border border-[#263449] bg-[#080D18] p-3 font-mono text-[11px] text-[#F1F5F9] overflow-x-auto">
                              {JSON.stringify(node.sanitized_payload, null, 2)}
                            </pre>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
