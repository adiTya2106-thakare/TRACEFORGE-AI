import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  BookOpen,
  Pause,
  Play,
  RotateCcw,
  StepForward,
} from "lucide-react";
import { fetchReplay, fetchTraces } from "../api/client";
import type { ReplayResponse, TraceSummary } from "../types";
import { EmptyState, ErrorState, LoadingState } from "../components/EmptyState";
import { EvidenceBadge } from "../components/EvidenceBadge";
import { StatusBadge } from "../components/StatusBadge";

export const ReplayLabPage: React.FC = () => {
  const { traceId } = useParams<{ traceId?: string }>();
  const navigate = useNavigate();

  const [traces, setTraces] = useState<TraceSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>(traceId || "");
  const [replay, setReplay] = useState<ReplayResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Playback state
  const [stepIndex, setStepIndex] = useState<number>(1);
  const [playing, setPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(1);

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
        setError(err instanceof Error ? err.message : "Failed to load traces.");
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
      setPlaying(false);
      try {
        const res = await fetchReplay(selectedId);
        setReplay(res);
        setStepIndex(res.original_events.length > 0 ? 1 : 0);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load replay session.");
      } finally {
        setLoading(false);
      }
    })();
  }, [selectedId]);

  useEffect(() => {
    if (!playing || !replay) return;
    const maxSteps = replay.original_events.length;
    if (stepIndex >= maxSteps) {
      setPlaying(false);
      return;
    }
    const delay = Math.max(200, Math.round(950 / speed));
    const timer = window.setTimeout(() => {
      setStepIndex((s) => Math.min(maxSteps, s + 1));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [playing, stepIndex, speed, replay]);

  if (loading) return <LoadingState message="Loading Deterministic Replay Laboratory..." />;
  if (error) return <ErrorState message={error} />;

  if (traces.length === 0 || !replay) {
    return (
      <EmptyState
        title="No Replay Sessions Available"
        description="Load demo scenarios on the Overview page to step through deterministic execution replays and counterfactuals."
        actionLabel="Go to Overview"
        onAction={() => navigate("/")}
      />
    );
  }

  const maxSteps = replay.original_events.length;
  const visibleOriginal = replay.original_events.slice(0, stepIndex);
  const visibleCounterfactual = replay.counterfactual_events.slice(
    0,
    Math.min(stepIndex, replay.counterfactual_events.length)
  );
  const currentEvent =
    stepIndex > 0 ? replay.original_events[stepIndex - 1] : replay.original_events[0];

  const ob = replay.simulated_orderbook;
  const cmp = replay.outcome_comparison;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">
            Deterministic Replay Laboratory
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Step through recorded execution sequences and compare against simulated counterfactual safeguards.
          </p>
        </div>

        <select
          value={selectedId}
          onChange={(e) => {
            setSelectedId(e.target.value);
            navigate(`/replay/${e.target.value}`);
          }}
          className="rounded-md border border-[#263449] bg-[#111B2D] px-3 py-1.5 font-mono text-xs text-[#39BDF8]"
        >
          {traces.map((t) => (
            <option key={t.trace_id} value={t.trace_id}>
              {t.trace_id} — {t.instrument} ({t.execution_result})
            </option>
          ))}
        </select>
      </div>

      {/* Disclaimer */}
      <div className="flex items-start gap-2.5 rounded-lg border border-[#F5B942]/40 bg-[#F5B942]/5 px-4 py-2.5 text-xs text-[#F1F5F9]">
        <AlertTriangle className="h-4 w-4 shrink-0 text-[#F5B942] mt-0.5" />
        <span>{replay.disclaimer}</span>
      </div>

      {/* Playback Controls + Outcome Comparison */}
      <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {playing ? (
              <button
                onClick={() => setPlaying(false)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#F5B942] px-3.5 py-1.5 text-xs font-semibold text-[#080D18]"
              >
                <Pause className="h-3.5 w-3.5" /> Pause
              </button>
            ) : (
              <button
                onClick={() => {
                  if (stepIndex >= maxSteps) setStepIndex(1);
                  setPlaying(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#39BDF8] px-3.5 py-1.5 text-xs font-semibold text-[#080D18]"
              >
                <Play className="h-3.5 w-3.5" /> {stepIndex > 1 && stepIndex < maxSteps ? "Resume" : "Start Replay"}
              </button>
            )}

            <button
              onClick={() => {
                setPlaying(false);
                setStepIndex((s) => Math.min(maxSteps, s + 1));
              }}
              disabled={stepIndex >= maxSteps}
              className="inline-flex items-center gap-1 rounded-md border border-[#263449] bg-[#172338] px-3 py-1.5 text-xs text-[#F1F5F9] disabled:opacity-40"
            >
              <StepForward className="h-3.5 w-3.5" /> Step +1
            </button>

            <button
              onClick={() => {
                setPlaying(false);
                setStepIndex(1);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[#263449] bg-[#172338] px-3 py-1.5 text-xs text-[#F1F5F9]"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#94A3B8]">Speed:</span>
            {[0.5, 1, 2, 4].map((sp) => (
              <button
                key={sp}
                onClick={() => setSpeed(sp)}
                className={`rounded px-2 py-1 font-mono ${
                  speed === sp
                    ? "bg-[#39BDF8]/20 text-[#39BDF8] border border-[#39BDF8]/40"
                    : "bg-[#172338] text-[#94A3B8] border border-[#263449]"
                }`}
              >
                {sp}x
              </button>
            ))}
            <span className="ml-2 font-mono text-[#F1F5F9]">
              Step {stepIndex} / {maxSteps}
            </span>
          </div>
        </div>

        {/* Scrubber */}
        <input
          type="range"
          min={1}
          max={Math.max(1, maxSteps)}
          value={stepIndex}
          onChange={(e) => {
            setPlaying(false);
            setStepIndex(Number(e.target.value));
          }}
          className="w-full accent-[#39BDF8]"
        />

        {/* Outcome Comparison Strip */}
        <div className="grid grid-cols-2 gap-3 pt-1 md:grid-cols-4 text-xs">
          <div className="rounded border border-[#263449] bg-[#0B1220] p-2.5">
            <div className="text-[10px] uppercase text-[#94A3B8]">Expected Qty</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#F1F5F9]">
              {cmp.expected_qty} {replay.instrument} ({cmp.expected_orders} ord)
            </div>
          </div>
          <div className="rounded border border-[#263449] bg-[#0B1220] p-2.5">
            <div className="text-[10px] uppercase text-[#94A3B8]">Observed Qty (Actual)</div>
            <div
              className={`mt-0.5 font-mono text-sm font-semibold ${
                cmp.observed_qty !== cmp.expected_qty ? "text-[#F05252]" : "text-[#22C55E]"
              }`}
            >
              {cmp.observed_qty} {replay.instrument} ({cmp.observed_orders} ord)
            </div>
          </div>
          <div className="rounded border border-[#8B7CFF]/40 bg-[#8B7CFF]/5 p-2.5">
            <div className="text-[10px] uppercase text-[#8B7CFF]">Counterfactual Qty (Sim)</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#22C55E]">
              {cmp.counterfactual_qty} {replay.instrument} ({cmp.counterfactual_orders} ord)
            </div>
          </div>
          <div className="rounded border border-[#263449] bg-[#0B1220] p-2.5">
            <div className="text-[10px] uppercase text-[#94A3B8]">Prevented Excess Exposure</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#39BDF8]">
              {cmp.prevented_excess_exposure} {replay.instrument}
            </div>
          </div>
        </div>
      </div>

      {/* Main Split: Original vs Counterfactual + Current Event & L2 Orderbook */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Original sequence */}
        <div className="lg:col-span-6 rounded-lg border border-[#263449] bg-[#111B2D] p-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#263449] pb-2.5">
            <h3 className="text-sm font-semibold text-[#F1F5F9]">Original Recorded Execution</h3>
            <EvidenceBadge label="OBSERVED FACT" />
          </div>
          <div className="mt-3 space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {visibleOriginal.map((ev) => (
              <div
                key={ev.event_id}
                className={`rounded border p-2.5 text-xs ${
                  ev.step === stepIndex
                    ? "border-[#39BDF8] bg-[#172338]"
                    : "border-[#263449] bg-[#0B1220]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[#94A3B8]">#{ev.step}</span>
                    <span className="font-semibold text-[#F1F5F9]">{ev.event_type}</span>
                    <StatusBadge value={ev.status} />
                  </div>
                  <span className="font-mono text-[10px] text-[#94A3B8]">{ev.source}</span>
                </div>
                <p className="mt-1 text-[#94A3B8]">{ev.evidence_summary}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Counterfactual sequence */}
        <div className="lg:col-span-6 rounded-lg border border-[#8B7CFF]/40 bg-[#111B2D] p-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#263449] pb-2.5">
            <div>
              <h3 className="text-sm font-semibold text-[#F1F5F9]">{replay.counterfactual_title}</h3>
            </div>
            <EvidenceBadge label="SIMULATED COUNTERFACTUAL" />
          </div>
          <p className="mt-2 text-xs text-[#94A3B8]">{replay.counterfactual_description}</p>
          <div className="mt-3 space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {visibleCounterfactual.map((ev) => (
              <div
                key={`${ev.event_id}_${ev.step}`}
                className="rounded border border-[#263449] bg-[#0B1220] p-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[#94A3B8]">#{ev.step}</span>
                    <span className="font-semibold text-[#F1F5F9]">{ev.event_type}</span>
                    <StatusBadge value={ev.status} />
                  </div>
                  <span className="font-mono text-[10px] text-[#8B7CFF]">COUNTERFACTUAL</span>
                </div>
                <p className="mt-1 text-[#94A3B8]">{ev.evidence_summary}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Split: Current Event Inspector + Synthetic L2 Order Book */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-lg border border-[#263449] bg-[#111B2D] p-4">
          <h3 className="text-sm font-semibold text-[#F1F5F9]">
            Current Inspected Event (Step {stepIndex})
          </h3>
          {currentEvent ? (
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex flex-wrap gap-3 font-mono text-[#94A3B8]">
                <span>ID: <strong className="text-[#39BDF8]">{currentEvent.event_id}</strong></span>
                <span>Order: <strong className="text-[#F1F5F9]">{currentEvent.order_id || "—"}</strong></span>
                <span>TS: <strong className="text-[#F1F5F9]">{currentEvent.timestamp}</strong></span>
              </div>
              <div className="font-mono text-[11px] text-[#39BDF8] break-all">
                SHA-256: {currentEvent.payload_hash}
              </div>
              <pre className="rounded border border-[#263449] bg-[#080D18] p-3 font-mono text-[11px] text-[#F1F5F9] overflow-x-auto">
                {JSON.stringify(currentEvent.sanitized_payload, null, 2)}
              </pre>
            </div>
          ) : null}
        </div>

        <div className="lg:col-span-6 rounded-lg border border-[#263449] bg-[#111B2D] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#39BDF8]" />
              <h3 className="text-sm font-semibold text-[#F1F5F9]">
                Simulated L2 Order-Book Snapshot ({ob.instrument})
              </h3>
            </div>
            <StatusBadge
              value={ob.liquidity_regime === "THIN_TOP_OF_BOOK" ? "WARNING" : "SUCCESS"}
            />
          </div>
          <p className="mt-1 text-xs text-[#94A3B8]">
            {ob.label} · Mid ${ob.reference_mid_price} · Spread ${ob.spread} · Regime: {ob.liquidity_regime}
          </p>

          <div className="mt-3 grid grid-cols-2 gap-3 text-xs font-mono">
            <div>
              <div className="mb-1 text-[10px] uppercase text-[#22C55E]">Simulated Bids</div>
              <div className="space-y-1">
                {ob.bids.map((b, i) => (
                  <div key={i} className="flex justify-between rounded bg-[#22C55E]/10 px-2 py-1">
                    <span className="text-[#22C55E]">{b.price.toFixed(2)}</span>
                    <span className="text-[#F1F5F9]">{b.size}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1 text-[10px] uppercase text-[#F05252]">Simulated Asks</div>
              <div className="space-y-1">
                {ob.asks.map((a, i) => (
                  <div key={i} className="flex justify-between rounded bg-[#F05252]/10 px-2 py-1">
                    <span className="text-[#F05252]">{a.price.toFixed(2)}</span>
                    <span className="text-[#F1F5F9]">{a.size}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
