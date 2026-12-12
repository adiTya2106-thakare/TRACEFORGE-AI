import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SkipForward,
} from "lucide-react";
import { fetchReplay, fetchTraces } from "../api/client";
import { EmptyState, ErrorState, LoadingState } from "../components/EmptyState";
import { EvidenceBadge } from "../components/EvidenceBadge";
import { StatusBadge } from "../components/StatusBadge";
import { useTraceContext } from "../context/TraceContext";
import type { ReplayResponse, TraceSummary } from "../types";

export const ReplayLabPage: React.FC = () => {
  const { traceId: routeTraceId } = useParams<{ traceId?: string }>();
  const navigate = useNavigate();
  const { selectedTraceId, setSelectedTraceId } = useTraceContext();

  const activeTraceId = routeTraceId || selectedTraceId || "trc_delta_phantom01";

  const [traces, setTraces] = useState<TraceSummary[]>([]);
  const [replay, setReplay] = useState<ReplayResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(900);

  useEffect(() => {
    fetchTraces({ page: 1, page_size: 40 })
      .then((res) => setTraces(res.items))
      .catch(() => {});
  }, []);

  const loadReplay = useCallback(async () => {
    setLoading(true);
    setError(null);
    setPlaying(false);
    setStepIdx(0);
    try {
      const data = await fetchReplay(activeTraceId);
      setReplay(data);
      setSelectedTraceId(data.trace_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load replay scenario");
    } finally {
      setLoading(false);
    }
  }, [activeTraceId, setSelectedTraceId]);

  useEffect(() => {
    loadReplay();
  }, [loadReplay]);

  useEffect(() => {
    if (!playing || !replay) return;
    if (stepIdx >= replay.original_events.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIdx((prev) => Math.min(replay.original_events.length - 1, prev + 1));
    }, speedMs);
    return () => window.clearTimeout(timer);
  }, [playing, stepIdx, speedMs, replay]);

  if (loading) return <LoadingState message="Calculating deterministic replay sequence..." />;
  if (error) return <ErrorState message={error} onRetry={loadReplay} />;
  if (!replay) {
    return (
      <EmptyState
        title="No Replay Data Found"
        description="Select or simulate a trace to inspect counterfactual execution playback."
      />
    );
  }

  const maxStep = Math.max(0, replay.original_events.length - 1);
  const currentEvent = replay.original_events[stepIdx];
  const comp = replay.outcome_comparison;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#D9DCD2] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B85436]">
            Module 05 · Deterministic Replay Engine
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#172B23]">
            Replay Laboratory
          </h1>
          <p className="mt-1 text-sm text-[#68766D]">
            Step through original stored telemetry and compare against counterfactual outcomes
            computed deterministically by the backend.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={replay.trace_id}
            onChange={(e) => {
              setSelectedTraceId(e.target.value);
              navigate(`/app/replay/${encodeURIComponent(e.target.value)}`);
            }}
            aria-label="Select trace for replay"
            className="rounded-lg border border-[#D9DCD2] bg-white px-3 py-2 font-mono text-xs font-medium text-[#172B23] focus:border-[#243D32] focus:outline-none"
          >
            {traces.map((t) => (
              <option key={t.trace_id} value={t.trace_id}>
                {t.trace_id} ({t.instrument} · {t.execution_result})
              </option>
            ))}
            {!traces.some((t) => t.trace_id === replay.trace_id) && (
              <option value={replay.trace_id}>{replay.trace_id}</option>
            )}
          </select>

          <button
            type="button"
            onClick={() => navigate("/app/scenario-lab")}
            className="rounded-lg bg-[#243D32] px-4 py-2 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23]"
          >
            Open Scenario Lab →
          </button>
        </div>
      </div>

      {/* Playback Controls */}
      <div className="rounded-2xl border border-[#D9DCD2] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#243D32] px-4 py-2 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23]"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? "Pause" : "Play Replay"}
            </button>

            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setStepIdx((prev) => Math.min(maxStep, prev + 1));
              }}
              disabled={stepIdx >= maxStep}
              className="inline-flex items-center gap-1 rounded-lg border border-[#D9DCD2] bg-[#F4F1E8] px-3 py-2 text-xs font-medium text-[#172B23] hover:bg-[#E8DFCD] disabled:opacity-40"
            >
              <SkipForward className="h-3.5 w-3.5" /> Step Forward
            </button>

            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setStepIdx(0);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#D9DCD2] bg-[#F4F1E8] px-3 py-2 text-xs font-medium text-[#172B23] hover:bg-[#E8DFCD]"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-[#68766D]">Speed:</span>
            {[
              { label: "0.5x", ms: 1600 },
              { label: "1x", ms: 900 },
              { label: "2x", ms: 450 },
              { label: "4x", ms: 220 },
            ].map((sp) => (
              <button
                key={sp.label}
                type="button"
                onClick={() => setSpeedMs(sp.ms)}
                className={`rounded-md border px-2.5 py-1 font-mono text-xs font-medium ${
                  speedMs === sp.ms
                    ? "border-[#243D32] bg-[#243D32] text-[#D8F36A]"
                    : "border-[#D9DCD2] bg-[#F4F1E8] text-[#172B23]"
                }`}
              >
                {sp.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrubber */}
        <div>
          <div className="flex justify-between font-mono text-xs text-[#68766D] mb-1">
            <span>
              Event {stepIdx + 1} of {replay.original_events.length}
            </span>
            <span>{currentEvent?.event_type}</span>
          </div>
          <input
            type="range"
            min={0}
            max={maxStep}
            value={stepIdx}
            onChange={(e) => {
              setPlaying(false);
              setStepIdx(Number(e.target.value));
            }}
            aria-label="Replay progress"
            className="w-full accent-[#243D32]"
          />
        </div>
      </div>

      {/* Outcome Comparison Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <div className="rounded-xl border border-[#D9DCD2] bg-white p-4">
          <div className="font-mono text-[10px] uppercase text-[#68766D]">Intended Exposure</div>
          <div className="mt-1 font-mono text-xl font-bold text-[#243D32]">
            {comp.expected_qty} ({comp.expected_orders} order)
          </div>
        </div>
        <div className="rounded-xl border border-[#B85436]/40 bg-[#B85436]/8 p-4">
          <div className="font-mono text-[10px] uppercase text-[#8F3A20]">Observed Original</div>
          <div className="mt-1 font-mono text-xl font-bold text-[#B85436]">
            {comp.observed_qty} ({comp.observed_orders} orders)
          </div>
        </div>
        <div className="rounded-xl border border-[#243D32]/30 bg-[#D8F36A]/45 p-4">
          <div className="font-mono text-[10px] uppercase text-[#172B23]">
            Counterfactual Simulation
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-[#172B23]">
            {comp.counterfactual_qty} ({comp.counterfactual_orders} order)
          </div>
        </div>
        <div className="rounded-xl border border-[#D9DCD2] bg-white p-4">
          <div className="font-mono text-[10px] uppercase text-[#68766D]">
            Excess Exposure Prevented
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-[#243D32]">
            {comp.prevented_excess_exposure} units
          </div>
        </div>
      </div>

      {/* Original vs Counterfactual Event Columns */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-2xl border border-[#D9DCD2] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#E8DFCD] pb-3">
            <h3 className="font-display text-base font-bold text-[#172B23]">
              Original Recorded Sequence
            </h3>
            <EvidenceBadge label="OBSERVED FACT" />
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {replay.original_events.slice(0, stepIdx + 1).map((ev, i) => (
              <div
                key={ev.event_id}
                className={`rounded-xl border p-3 text-xs ${
                  i === stepIdx
                    ? "border-[#243D32] bg-[#D8F36A]/32"
                    : "border-[#D9DCD2] bg-[#F4F1E8]/55"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#172B23]">
                    #{ev.step} {ev.event_type}
                  </span>
                  <StatusBadge value={ev.status} />
                </div>
                <p className="mt-1 text-[#68766D]">{ev.evidence_summary}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-[#D9DCD2] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#E8DFCD] pb-3">
            <h3 className="font-display text-base font-bold text-[#172B23]">
              {replay.counterfactual_title}
            </h3>
            <EvidenceBadge label="SIMULATED COUNTERFACTUAL" />
          </div>
          <p className="text-xs text-[#68766D]">{replay.counterfactual_description}</p>
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {replay.counterfactual_events.slice(0, stepIdx + 1).map((ev, i) => (
              <div
                key={ev.event_id + i}
                className="rounded-xl border border-[#D9DCD2] bg-[#E8DFCD]/45 p-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#243D32]">
                    #{ev.step} {ev.event_type}
                  </span>
                  <StatusBadge value={ev.status} />
                </div>
                <p className="mt-1 text-[#172B23]">{ev.evidence_summary}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Synthetic L2 Order Book & Current Step Payload */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-2xl border border-[#D9DCD2] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#172B23]">
              Simulated Order-Book Context
            </h3>
            <span className="rounded bg-[#E8DFCD] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#243D32]">
              {replay.simulated_orderbook.label}
            </span>
          </div>
          <div className="font-mono text-xs text-[#68766D]">
            Mid: ${replay.simulated_orderbook.reference_mid_price.toLocaleString()} · Spread: $
            {replay.simulated_orderbook.spread} · Regime:{" "}
            {replay.simulated_orderbook.liquidity_regime}
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs font-mono">
            <div>
              <div className="mb-1 text-[10px] uppercase text-[#243D32] font-semibold">Bids</div>
              {replay.simulated_orderbook.bids.map((b, i) => (
                <div
                  key={i}
                  className="flex justify-between rounded border border-[#E8DFCD] px-2 py-1 mb-1"
                >
                  <span className="text-[#243D32]">${b.price}</span>
                  <span>{b.size}</span>
                </div>
              ))}
            </div>
            <div>
              <div className="mb-1 text-[10px] uppercase text-[#B85436] font-semibold">Asks</div>
              {replay.simulated_orderbook.asks.map((a, i) => (
                <div
                  key={i}
                  className="flex justify-between rounded border border-[#E8DFCD] px-2 py-1 mb-1"
                >
                  <span className="text-[#B85436]">${a.price}</span>
                  <span>{a.size}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-[#243D32] bg-[#243D32] p-5 text-[#F4F1E8] space-y-3">
          <div className="flex items-center gap-2 font-mono text-xs uppercase text-[#D8F36A]">
            <ShieldCheck className="h-4 w-4" />
            Active Replay Step Inspection
          </div>
          {currentEvent && (
            <pre className="max-h-56 overflow-auto rounded-xl bg-[#172B23] p-3 font-mono text-[11px] text-[#DCE4DF]">
              {JSON.stringify(currentEvent.sanitized_payload, null, 2)}
            </pre>
          )}
          <div className="text-[11px] text-[#C7D3CC] border-t border-[#345446] pt-2">
            {replay.disclaimer}
          </div>
        </div>
      </div>
    </div>
  );
};
