import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  Clock,
  GitBranch,
  Maximize2,
  PlaySquare,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { fetchTraceTimeline, fetchTraces } from "../api/client";
import { EmptyState, ErrorState, LoadingState } from "../components/EmptyState";
import { StatusBadge } from "../components/StatusBadge";
import { useTraceContext } from "../context/TraceContext";
import type { TimelineNode, TimelineResponse, TraceSummary } from "../types";

export const TimelineExplorerPage: React.FC = () => {
  const { traceId: routeTraceId } = useParams<{ traceId?: string }>();
  const navigate = useNavigate();
  const { selectedTraceId, setSelectedTraceId } = useTraceContext();

  const activeTraceId = routeTraceId || selectedTraceId || "trc_delta_phantom01";

  const [traceOptions, setTraceOptions] = useState<TraceSummary[]>([]);
  const [timeline, setTimeline] = useState<TimelineResponse | null>(null);
  const [selectedNode, setSelectedNode] = useState<TimelineNode | null>(null);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchTraces({ page: 1, page_size: 40 })
      .then((res) => setTraceOptions(res.items))
      .catch(() => {});
  }, []);

  const loadTimeline = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTraceTimeline(activeTraceId);
      setTimeline(data);
      setSelectedTraceId(data.trace_id);
      const deviation = data.events.find((e) => e.is_deviation_point);
      setSelectedNode(deviation || data.events[0] || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load execution timeline");
    } finally {
      setLoading(false);
    }
  }, [activeTraceId, setSelectedTraceId]);

  useEffect(() => {
    loadTimeline();
  }, [loadTimeline]);

  // Compute deterministic DAG layout from backend nodes
  const graphLayout = useMemo(() => {
    if (!timeline) return null;
    const branches = timeline.branches.length > 0 ? timeline.branches : ["primary"];
    const nodeW = 196;
    const nodeH = 74;
    const colGap = 236;
    const rowGap = 114;

    // Assign column based on sequence_index within trace or branch step so parallel forks stack vertically
    const branchCounters: Record<string, number> = {};
    const primaryCount = timeline.events.filter((e) => e.branch_id === branches[0]).length;

    const positioned = timeline.events.map((ev, idx) => {
      const rowIdx = Math.max(0, branches.indexOf(ev.branch_id));
      let colIdx = idx;
      if (branches.length > 1) {
        if (rowIdx === 0) {
          colIdx = branchCounters[ev.branch_id] ?? 0;
          branchCounters[ev.branch_id] = colIdx + 1;
        } else {
          // Align branch fork near midpoint of primary path so duplicate retry visibly splits
          const bStep = branchCounters[ev.branch_id] ?? 0;
          branchCounters[ev.branch_id] = bStep + 1;
          colIdx = Math.max(1, Math.min(primaryCount - 1, bStep + 2));
        }
      }
      return {
        node: ev,
        x: 36 + colIdx * colGap,
        y: 36 + rowIdx * rowGap,
        rowIdx,
        colIdx,
      };
    });

    const posById = new Map(positioned.map((p) => [p.node.event_id, p]));
    const edges: Array<{
      id: string;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      isAnomaly: boolean;
    }> = [];

    positioned.forEach((item, index) => {
      const ev = item.node;
      let parentPos =
        ev.related_event_ids
          ?.map((rid) => posById.get(rid))
          .find(Boolean) || (index > 0 ? positioned[index - 1] : undefined);

      // Keep same-branch sequential edge if no cross-branch parent
      if (parentPos && ev.branch_id !== branches[0] && (!ev.related_event_ids || ev.related_event_ids.length === 0)) {
        const sameBranchPrev = [...positioned.slice(0, index)]
          .reverse()
          .find((p) => p.node.branch_id === ev.branch_id);
        if (sameBranchPrev) parentPos = sameBranchPrev;
      }

      if (parentPos && parentPos.node.event_id !== ev.event_id) {
        const isAnomaly =
          ev.is_deviation_point ||
          ["FAILED", "ERROR", "WARNING", "CRITICAL"].includes(ev.status.toUpperCase()) ||
          ev.branch_id !== branches[0];
        edges.push({
          id: `${parentPos.node.event_id}->${ev.event_id}`,
          fromX: parentPos.x + nodeW,
          fromY: parentPos.y + nodeH / 2,
          toX: item.x,
          toY: item.y + nodeH / 2,
          isAnomaly,
        });
      }
    });

    const maxX = Math.max(720, ...positioned.map((p) => p.x + nodeW + 48));
    const maxY = Math.max(220, ...positioned.map((p) => p.y + nodeH + 40));

    return { positioned, edges, nodeW, nodeH, width: maxX, height: maxY };
  }, [timeline]);

  if (loading) return <LoadingState message="Reconstructing execution DAG & timeline..." />;
  if (error) return <ErrorState message={error} onRetry={loadTimeline} />;
  if (!timeline || timeline.events.length === 0) {
    return (
      <EmptyState
        title="No Events Available for Timeline"
        description="Load demo scenarios or run a custom simulation first."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#D9DCD2] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B85436]">
            Module 02 · Interactive Execution Reconstruction
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#172B23]">
            Execution Reconstruction Graph
          </h1>
          <p className="mt-1 text-sm text-[#68766D]">
            Visual causal graph &amp; chronology derived strictly from persisted events. Branching
            paths highlight duplicate retries or diverging execution flows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={timeline.trace_id}
            onChange={(e) => {
              setSelectedTraceId(e.target.value);
              navigate(`/app/timeline/${encodeURIComponent(e.target.value)}`);
            }}
            aria-label="Select execution trace"
            className="rounded-lg border border-[#D9DCD2] bg-white px-3 py-2 font-mono text-xs font-medium text-[#172B23] focus:border-[#243D32] focus:outline-none"
          >
            {traceOptions.map((t) => (
              <option key={t.trace_id} value={t.trace_id}>
                {t.trace_id} ({t.instrument} · {t.execution_result})
              </option>
            ))}
            {!traceOptions.some((t) => t.trace_id === timeline.trace_id) && (
              <option value={timeline.trace_id}>{timeline.trace_id}</option>
            )}
          </select>

          <button
            type="button"
            onClick={() => navigate(`/app/investigations/${timeline.trace_id}`)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#243D32] px-3.5 py-2 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23]"
          >
            <Sparkles className="h-3.5 w-3.5" /> Investigation
          </button>

          <button
            type="button"
            onClick={() => navigate(`/app/replay/${timeline.trace_id}`)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCD2] bg-white px-3.5 py-2 text-xs font-semibold text-[#172B23] hover:bg-[#E8DFCD]"
          >
            <PlaySquare className="h-3.5 w-3.5" /> Replay
          </button>
        </div>
      </div>

      {/* Warnings Strip (missing/delayed/out-of-order events) */}
      {timeline.warnings.length > 0 && (
        <div className="space-y-2">
          {timeline.warnings.map((w, idx) => (
            <div
              key={idx}
              className="flex items-start gap-2.5 rounded-xl border border-[#B85436]/40 bg-[#B85436]/10 px-4 py-3 text-xs text-[#8F3A20]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <span className="font-mono font-bold">[{w.code}]</span> {w.message}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Signature Interactive SVG Reconstruction Graph */}
      <div className="rounded-2xl border border-[#D9DCD2] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8DFCD] pb-3">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#172B23]">
              <span className="h-3 w-3 rounded-full bg-[#243D32]" /> Verified Flow
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[#8F3A20]">
              <span className="h-3 w-3 rounded-full bg-[#B85436]" /> Anomaly / Branch Fork
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[#172B23]">
              <span className="h-3 w-3 rounded-full border border-[#243D32] bg-[#D8F36A]" />{" "}
              Selected Node
            </span>
            {timeline.has_branching && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#B85436]/12 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#8F3A20]">
                <GitBranch className="h-3 w-3" /> Branching Detected ({timeline.branches.join(" / ")})
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
              className="rounded-lg border border-[#D9DCD2] bg-[#F4F1E8] p-1.5 text-[#172B23] hover:bg-[#E8DFCD]"
              aria-label="Zoom out graph"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#D9DCD2] bg-[#F4F1E8] px-2.5 py-1 font-mono text-xs text-[#172B23]"
              aria-label="Reset zoom"
            >
              <Maximize2 className="h-3 w-3" /> {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}
              className="rounded-lg border border-[#D9DCD2] bg-[#F4F1E8] p-1.5 text-[#172B23] hover:bg-[#E8DFCD]"
              aria-label="Zoom in graph"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl bg-[#F4F1E8] p-4">
          {graphLayout && (
            <svg
              width={graphLayout.width * zoom}
              height={graphLayout.height * zoom}
              viewBox={`0 0 ${graphLayout.width} ${graphLayout.height}`}
              className="select-none"
              role="img"
              aria-label="Interactive execution reconstruction graph"
            >
              <defs>
                <marker
                  id="arrow-forest"
                  markerWidth="8"
                  markerHeight="8"
                  refX="7"
                  refY="4"
                  orient="auto"
                >
                  <path d="M0,0 L8,4 L0,8 Z" fill="#243D32" />
                </marker>
                <marker
                  id="arrow-copper"
                  markerWidth="8"
                  markerHeight="8"
                  refX="7"
                  refY="4"
                  orient="auto"
                >
                  <path d="M0,0 L8,4 L0,8 Z" fill="#B85436" />
                </marker>
              </defs>

              {/* Edges */}
              {graphLayout.edges.map((edge) => {
                const midX = (edge.fromX + edge.toX) / 2;
                const d = `M ${edge.fromX} ${edge.fromY} C ${midX} ${edge.fromY}, ${midX} ${edge.toY}, ${edge.toX} ${edge.toY}`;
                return (
                  <path
                    key={edge.id}
                    d={d}
                    fill="none"
                    stroke={edge.isAnomaly ? "#B85436" : "#243D32"}
                    strokeWidth={edge.isAnomaly ? 2.4 : 1.8}
                    markerEnd={edge.isAnomaly ? "url(#arrow-copper)" : "url(#arrow-forest)"}
                  />
                );
              })}

              {/* Event Nodes */}
              {graphLayout.positioned.map(({ node, x, y }) => {
                const isSelected = selectedNode?.event_id === node.event_id;
                const isAnomaly =
                  node.is_deviation_point ||
                  ["FAILED", "ERROR", "WARNING", "CRITICAL"].includes(node.status.toUpperCase());

                const fill = isSelected
                  ? "#D8F36A"
                  : isAnomaly
                    ? "#FFF2EE"
                    : "#FFFFFF";
                const stroke = isSelected
                  ? "#172B23"
                  : isAnomaly
                    ? "#B85436"
                    : "#243D32";

                return (
                  <g
                    key={node.event_id}
                    onClick={() => setSelectedNode(node)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x}
                      y={y}
                      width={graphLayout.nodeW}
                      height={graphLayout.nodeH}
                      rx={10}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isSelected || node.is_deviation_point ? 2.4 : 1.4}
                    />
                    <text
                      x={x + 12}
                      y={y + 21}
                      fill={isAnomaly && !isSelected ? "#8F3A20" : "#172B23"}
                      fontSize="10"
                      fontWeight="700"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      #{node.sequence_index} · {node.status}
                    </text>
                    <text
                      x={x + 12}
                      y={y + 40}
                      fill="#172B23"
                      fontSize="12"
                      fontWeight="700"
                      fontFamily="Space Grotesk, sans-serif"
                    >
                      {node.event_type.length > 21
                        ? `${node.event_type.slice(0, 20)}…`
                        : node.event_type}
                    </text>
                    <text
                      x={x + 12}
                      y={y + 58}
                      fill="#68766D"
                      fontSize="10"
                      fontFamily="Manrope, sans-serif"
                    >
                      {node.source} ·{" "}
                      {node.elapsed_from_prev_ms !== null
                        ? `+${node.elapsed_from_prev_ms}ms`
                        : "t=0ms"}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>
      </div>

      {/* Sequence List + Selected Event Forensic Inspector */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-2xl border border-[#D9DCD2] bg-white p-5 space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#E8DFCD] pb-3">
            <h2 className="font-display text-base font-bold text-[#172B23]">
              Chronological Event Sequence ({timeline.total_events})
            </h2>
            <span className="font-mono text-xs text-[#68766D]">
              Total span: {timeline.total_duration_ms ?? 0} ms
            </span>
          </div>

          <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
            {timeline.events.map((ev) => {
              const selected = selectedNode?.event_id === ev.event_id;
              return (
                <button
                  key={ev.event_id}
                  type="button"
                  onClick={() => setSelectedNode(ev)}
                  className={`w-full rounded-xl border p-3.5 text-left transition-all ${
                    selected
                      ? "border-[#243D32] bg-[#D8F36A]/32"
                      : ev.is_deviation_point
                        ? "border-[#B85436]/55 bg-[#B85436]/8 hover:border-[#B85436]"
                        : "border-[#D9DCD2] bg-[#F4F1E8]/45 hover:border-[#243D32]/50"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#172B23]">
                      #{ev.sequence_index} {ev.event_type}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {ev.is_deviation_point && (
                        <span className="rounded bg-[#B85436] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                          DEVIATION
                        </span>
                      )}
                      <StatusBadge value={ev.status} />
                    </div>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#68766D]">
                    <span>{ev.source}</span>
                    <span>Branch: {ev.branch_id}</span>
                    <span>
                      <Clock className="inline h-3 w-3 mr-0.5" />
                      {ev.elapsed_from_prev_ms !== null
                        ? `+${ev.elapsed_from_prev_ms} ms`
                        : "0 ms"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#172B23]">{ev.evidence_summary}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6">
          {selectedNode && (
            <div className="sticky top-20 rounded-2xl border border-[#243D32] bg-[#243D32] p-6 text-[#F4F1E8] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#345446] pb-3">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#D8F36A]">
                    Selected Event Node · #{selectedNode.sequence_index}
                  </div>
                  <h3 className="mt-0.5 font-display text-xl font-bold text-white">
                    {selectedNode.event_type}
                  </h3>
                </div>
                <StatusBadge value={selectedNode.status} />
              </div>

              {selectedNode.is_deviation_point && selectedNode.deviation_reason && (
                <div className="rounded-xl border border-[#B85436] bg-[#B85436]/20 p-3 text-xs text-[#F4F1E8]">
                  <strong>First Deviation:</strong> {selectedNode.deviation_reason}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="font-mono text-[10px] uppercase text-[#9EB2A7]">UTC Timestamp</div>
                  <div className="mt-0.5 font-mono text-white">{selectedNode.utc_display}</div>
                </div>
                <div>
                  <div className="font-mono text-[10px] uppercase text-[#9EB2A7]">Precision / Flag</div>
                  <div className="mt-0.5 font-mono text-white">
                    {selectedNode.timestamp_precision} ·{" "}
                    {selectedNode.is_simulated_timestamp ? "SIMULATED" : "RECORDED"}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[10px] uppercase text-[#9EB2A7]">Source Component</div>
                  <div className="mt-0.5 text-white">{selectedNode.source}</div>
                </div>
                <div>
                  <div className="font-mono text-[10px] uppercase text-[#9EB2A7]">Order Reference</div>
                  <div className="mt-0.5 font-mono text-white">
                    {selectedNode.order_id || "None"}
                  </div>
                </div>
              </div>

              <div>
                <div className="font-mono text-[10px] uppercase text-[#9EB2A7]">
                  SHA-256 Payload Fingerprint
                </div>
                <div className="mt-1 truncate rounded bg-[#172B23] px-2.5 py-1.5 font-mono text-[11px] text-[#D8F36A]">
                  {selectedNode.payload_hash}
                </div>
              </div>

              <div>
                <div className="font-mono text-[10px] uppercase text-[#9EB2A7]">
                  Sanitized Event Payload
                </div>
                <pre className="mt-1 max-h-60 overflow-auto rounded-xl bg-[#172B23] p-3 font-mono text-[11px] text-[#DCE4DF]">
                  {JSON.stringify(selectedNode.sanitized_payload, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
