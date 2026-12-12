import React, { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  BookOpen,
  FlaskConical,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  StepForward,
} from "lucide-react";
import { fetchReplay, fetchTraces, runCustomSimulation } from "../api/client";
import type {
  CustomSimulationRequest,
  CustomSimulationResponse,
  ReplayResponse,
  TraceSummary,
} from "../types";
import { EmptyState, ErrorState, LoadingState } from "../components/EmptyState";
import { EvidenceBadge } from "../components/EvidenceBadge";
import { StatusBadge } from "../components/StatusBadge";

export const ReplayLabPage: React.FC = () => {
  const { traceId } = useParams<{ traceId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<"replay" | "scenario-lab">(
    searchParams.get("tab") === "scenario-lab" ? "scenario-lab" : "replay"
  );

  const [traces, setTraces] = useState<TraceSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>(traceId || "");
  const [replay, setReplay] = useState<ReplayResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [stepIndex, setStepIndex] = useState<number>(1);
  const [playing, setPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(1);

  // Interactive Custom Scenario Lab form state
  const [simForm, setSimForm] = useState<CustomSimulationRequest>({
    instrument: "BTC-PERP",
    side: "BUY",
    intended_qty: 2,
    webhook_deliveries: 2,
    ack_delay_ms: 2600,
    retry_interval_ms: 3200,
    auth_valid: true,
    rate_limit_hit: false,
    liquidity_profile: "DEEP",
    idempotency_enabled: false,
    idempotency_window_sec: 30,
    bot_id: "bot_sim_lab_01",
  });
  const [simulating, setSimulating] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);
  const [simResult, setSimResult] = useState<CustomSimulationResponse | null>(null);

  useEffect(() => {
    if (searchParams.get("tab") === "scenario-lab") {
      setActiveTab("scenario-lab");
    }
  }, [searchParams]);

  const loadTracesList = async () => {
    try {
      const res = await fetchTraces({ page: 1, page_size: 50 });
      setTraces(res.items);
      if (!traceId && !selectedId && res.items.length > 0) {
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
  };

  useEffect(() => {
    loadTracesList();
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

  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSimulating(true);
    setSimError(null);
    try {
      const res = await runCustomSimulation(simForm);
      setSimResult(res);
      setSelectedId(res.trace.trace_id);
      setReplay(res.replay);
      setStepIndex(res.replay.original_events.length > 0 ? 1 : 0);
      await loadTracesList();
      window.dispatchEvent(new CustomEvent("traceforge:refresh"));
    } catch (err: unknown) {
      setSimError(
        err instanceof Error ? err.message : "Invalid simulation configuration or server error."
      );
    } finally {
      setSimulating(false);
    }
  };

  if (loading && activeTab === "replay") {
    return <LoadingState message="Loading Deterministic Replay Laboratory..." />;
  }
  if (error && activeTab === "replay") return <ErrorState message={error} />;

  const maxSteps = replay?.original_events.length || 0;
  const visibleOriginal = replay ? replay.original_events.slice(0, stepIndex) : [];
  const visibleCounterfactual = replay
    ? replay.counterfactual_events.slice(0, Math.min(stepIndex, replay.counterfactual_events.length))
    : [];
  const currentEvent =
    replay && stepIndex > 0 ? replay.original_events[stepIndex - 1] : replay?.original_events[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">
            Deterministic Replay & Scenario Laboratory
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Replay recorded executions against counterfactual safeguards, or synthesize custom failure scenarios in SQLite.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-[#263449] bg-[#0B1220] p-0.5 text-xs">
            <button
              onClick={() => {
                setActiveTab("replay");
                setSearchParams({});
              }}
              className={`rounded px-3 py-1.5 font-medium ${
                activeTab === "replay" ? "bg-[#172338] text-[#39BDF8]" : "text-[#94A3B8]"
              }`}
            >
              Replay Laboratory
            </button>
            <button
              onClick={() => {
                setActiveTab("scenario-lab");
                setSearchParams({ tab: "scenario-lab" });
              }}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium ${
                activeTab === "scenario-lab" ? "bg-[#172338] text-[#8B7CFF]" : "text-[#94A3B8]"
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" /> Custom Scenario Lab
            </button>
          </div>

          {activeTab === "replay" && traces.length > 0 && (
            <select
              aria-label="Select trace for replay"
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
          )}
        </div>
      </div>

      {activeTab === "scenario-lab" ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Scenario Configurator */}
          <form
            onSubmit={handleRunSimulation}
            className="lg:col-span-5 rounded-lg border border-[#263449] bg-[#111B2D] p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#263449] pb-3">
              <div>
                <h2 className="text-sm font-semibold text-[#F1F5F9]">
                  Configure Simulated Execution
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Generates a live persisted trace and runs the forensic investigator dynamically.
                </p>
              </div>
              <ShieldCheck className="h-5 w-5 text-[#22C55E]" />
            </div>

            {simError && (
              <div className="rounded border border-[#F05252]/40 bg-[#F05252]/10 p-2.5 text-xs text-[#F05252]">
                {simError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[#94A3B8] mb-1">Instrument</label>
                <select
                  value={simForm.instrument}
                  onChange={(e) =>
                    setSimForm({
                      ...simForm,
                      instrument: e.target.value as CustomSimulationRequest["instrument"],
                    })
                  }
                  className="w-full rounded border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 text-[#F1F5F9]"
                >
                  <option value="BTC-PERP">BTC-PERP</option>
                  <option value="ETH-PERP">ETH-PERP</option>
                  <option value="SOL-PERP">SOL-PERP</option>
                  <option value="BTC-OPT-SIM">BTC-OPT-SIM</option>
                </select>
              </div>

              <div>
                <label className="block text-[#94A3B8] mb-1">Side & Quantity</label>
                <div className="flex gap-1.5">
                  <select
                    value={simForm.side}
                    onChange={(e) =>
                      setSimForm({ ...simForm, side: e.target.value as "BUY" | "SELL" })
                    }
                    className="rounded border border-[#263449] bg-[#0B1220] px-2 py-1.5 text-[#F1F5F9]"
                  >
                    <option value="BUY">BUY</option>
                    <option value="SELL">SELL</option>
                  </select>
                  <input
                    type="number"
                    min="0.1"
                    max="1000"
                    step="0.1"
                    value={simForm.intended_qty}
                    onChange={(e) =>
                      setSimForm({ ...simForm, intended_qty: parseFloat(e.target.value) || 1 })
                    }
                    className="w-full rounded border border-[#263449] bg-[#0B1220] px-2 py-1.5 font-mono text-[#F1F5F9]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#94A3B8] mb-1">Webhook Deliveries (1–5)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={simForm.webhook_deliveries}
                  onChange={(e) =>
                    setSimForm({
                      ...simForm,
                      webhook_deliveries: Math.max(1, Math.min(5, parseInt(e.target.value, 10) || 1)),
                    })
                  }
                  className="w-full rounded border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 font-mono text-[#F1F5F9]"
                />
              </div>

              <div>
                <label className="block text-[#94A3B8] mb-1">Retry Interval (ms)</label>
                <input
                  type="number"
                  min={50}
                  max={30000}
                  step={50}
                  value={simForm.retry_interval_ms}
                  onChange={(e) =>
                    setSimForm({ ...simForm, retry_interval_ms: parseInt(e.target.value, 10) || 1000 })
                  }
                  className="w-full rounded border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 font-mono text-[#F1F5F9]"
                />
              </div>

              <div>
                <label className="block text-[#94A3B8] mb-1">ACK Delay (ms)</label>
                <input
                  type="number"
                  min={50}
                  max={30000}
                  step={50}
                  value={simForm.ack_delay_ms}
                  onChange={(e) =>
                    setSimForm({ ...simForm, ack_delay_ms: parseInt(e.target.value, 10) || 200 })
                  }
                  className="w-full rounded border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 font-mono text-[#F1F5F9]"
                />
              </div>

              <div>
                <label className="block text-[#94A3B8] mb-1">Order-Book Liquidity</label>
                <select
                  value={simForm.liquidity_profile}
                  onChange={(e) =>
                    setSimForm({
                      ...simForm,
                      liquidity_profile: e.target.value as CustomSimulationRequest["liquidity_profile"],
                    })
                  }
                  className="w-full rounded border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 text-[#F1F5F9]"
                >
                  <option value="DEEP">DEEP (Full Fill)</option>
                  <option value="THIN">THIN (Partial Fill)</option>
                  <option value="SLIPPAGE_SHOCK">SLIPPAGE_SHOCK (68 bps)</option>
                </select>
              </div>
            </div>

            <div className="space-y-2.5 rounded border border-[#263449] bg-[#0B1220] p-3 text-xs">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-[#F1F5F9]">Idempotency Protection Enabled</span>
                <input
                  type="checkbox"
                  checked={simForm.idempotency_enabled}
                  onChange={(e) =>
                    setSimForm({ ...simForm, idempotency_enabled: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#22C55E]"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-[#F1F5F9]">Authentication Valid (HMAC / Timestamp)</span>
                <input
                  type="checkbox"
                  checked={simForm.auth_valid}
                  onChange={(e) => setSimForm({ ...simForm, auth_valid: e.target.checked })}
                  className="h-4 w-4 accent-[#39BDF8]"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-[#F1F5F9]">Simulate API Rate-Limit (HTTP 429)</span>
                <input
                  type="checkbox"
                  checked={simForm.rate_limit_hit}
                  onChange={(e) =>
                    setSimForm({ ...simForm, rate_limit_hit: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#F05252]"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={simulating}
              className="w-full rounded-md bg-[#39BDF8] py-2 text-sm font-semibold text-[#080D18] hover:bg-[#5ecbfa] disabled:opacity-50"
            >
              {simulating ? "Simulating & Investigating..." : "Run Simulation"}
            </button>
          </form>

          {/* Simulation Result Panel */}
          <div className="lg:col-span-7 space-y-4">
            {simResult ? (
              <div className="rounded-lg border border-[#39BDF8]/40 bg-[#111B2D] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs text-[#39BDF8]">
                      {simResult.trace.trace_id}
                    </div>
                    <h3 className="text-base font-semibold text-[#F1F5F9]">
                      Dynamic Simulation Result
                    </h3>
                  </div>
                  <div className="flex gap-2">
                    <StatusBadge value={simResult.trace.execution_result} size="md" />
                    <StatusBadge value={simResult.investigation.fault_domain} size="md" />
                  </div>
                </div>

                <p className="text-xs text-[#94A3B8]">{simResult.simulation_summary}</p>

                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="rounded border border-[#263449] bg-[#0B1220] p-3">
                    <div className="text-[10px] uppercase text-[#94A3B8]">Expected Qty</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-[#22C55E]">
                      {simResult.trace.expected_qty} {simResult.trace.instrument}
                    </div>
                  </div>
                  <div className="rounded border border-[#263449] bg-[#0B1220] p-3">
                    <div className="text-[10px] uppercase text-[#94A3B8]">Observed Qty</div>
                    <div
                      className={`mt-1 font-mono text-sm font-semibold ${
                        simResult.trace.observed_qty !== simResult.trace.expected_qty
                          ? "text-[#F05252]"
                          : "text-[#22C55E]"
                      }`}
                    >
                      {simResult.trace.observed_qty} ({simResult.trace.observed_order_count} ord)
                    </div>
                  </div>
                  <div className="rounded border border-[#263449] bg-[#0B1220] p-3">
                    <div className="text-[10px] uppercase text-[#94A3B8]">Evidence Strength</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-[#39BDF8]">
                      {simResult.investigation.evidence_strength}
                    </div>
                  </div>
                </div>

                <div className="rounded border border-[#263449] bg-[#0B1220] p-3 text-xs space-y-1.5">
                  <div className="font-semibold text-[#F1F5F9]">Investigator Conclusion:</div>
                  <p className="text-[#94A3B8]">{simResult.investigation.likely_root_cause}</p>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#263449]">
                  <button
                    onClick={() => navigate(`/traces/${simResult.trace.trace_id}`)}
                    className="rounded border border-[#263449] bg-[#172338] px-3 py-1.5 text-xs text-[#39BDF8] hover:border-[#39BDF8]"
                  >
                    Open Trace Detail
                  </button>
                  <button
                    onClick={() => navigate(`/timeline/${simResult.trace.trace_id}`)}
                    className="rounded border border-[#263449] bg-[#172338] px-3 py-1.5 text-xs text-[#F1F5F9] hover:border-[#39BDF8]"
                  >
                    Open Timeline
                  </button>
                  <button
                    onClick={() => navigate(`/investigations/${simResult.trace.trace_id}`)}
                    className="rounded border border-[#263449] bg-[#172338] px-3 py-1.5 text-xs text-[#F1F5F9] hover:border-[#39BDF8]"
                  >
                    Open Investigation
                  </button>
                  <button
                    onClick={() => {
                      setActiveTab("replay");
                      setSearchParams({});
                    }}
                    className="rounded bg-[#8B7CFF] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Replay This Trace
                  </button>
                  <button
                    onClick={() => navigate(`/reports/${simResult.trace.trace_id}`)}
                    className="rounded border border-[#263449] bg-[#172338] px-3 py-1.5 text-xs text-[#22C55E]"
                  >
                    Forensic Report
                  </button>
                </div>
              </div>
            ) : (
              <EmptyState
                title="Custom Scenario Sandbox Ready"
                description="Adjust webhook deliveries, ACK delay, authentication, rate limits, or idempotency protection on the left and click Run Simulation. Try running 2 deliveries with Idempotency OFF, then ON!"
              />
            )}
          </div>
        </div>
      ) : traces.length === 0 || !replay ? (
        <EmptyState
          title="No Replay Sessions Available"
          description="Load demo scenarios on the Overview page or run a simulation in the Custom Scenario Lab."
          actionLabel="Open Custom Scenario Lab"
          onAction={() => setActiveTab("scenario-lab")}
        />
      ) : (
        <>
          <div className="flex items-start gap-2.5 rounded-lg border border-[#F5B942]/40 bg-[#F5B942]/5 px-4 py-2.5 text-xs text-[#F1F5F9]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#F5B942] mt-0.5" />
            <span>{replay.disclaimer}</span>
          </div>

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
                  <RotateCcw className="h-3.5 w-3.5" /> Restart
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

            <div className="grid grid-cols-2 gap-3 pt-1 md:grid-cols-4 text-xs">
              <div className="rounded border border-[#263449] bg-[#0B1220] p-2.5">
                <div className="text-[10px] uppercase text-[#94A3B8]">Expected Qty</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-[#F1F5F9]">
                  {replay.outcome_comparison.expected_qty} {replay.instrument} ({replay.outcome_comparison.expected_orders} ord)
                </div>
              </div>
              <div className="rounded border border-[#263449] bg-[#0B1220] p-2.5">
                <div className="text-[10px] uppercase text-[#94A3B8]">Observed Qty (Actual)</div>
                <div
                  className={`mt-0.5 font-mono text-sm font-semibold ${
                    replay.outcome_comparison.observed_qty !== replay.outcome_comparison.expected_qty
                      ? "text-[#F05252]"
                      : "text-[#22C55E]"
                  }`}
                >
                  {replay.outcome_comparison.observed_qty} {replay.instrument} ({replay.outcome_comparison.observed_orders} ord)
                </div>
              </div>
              <div className="rounded border border-[#8B7CFF]/40 bg-[#8B7CFF]/5 p-2.5">
                <div className="text-[10px] uppercase text-[#8B7CFF]">Counterfactual Qty (Sim)</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-[#22C55E]">
                  {replay.outcome_comparison.counterfactual_qty} {replay.instrument} ({replay.outcome_comparison.counterfactual_orders} ord)
                </div>
              </div>
              <div className="rounded border border-[#263449] bg-[#0B1220] p-2.5">
                <div className="text-[10px] uppercase text-[#94A3B8]">Prevented Excess Exposure</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-[#39BDF8]">
                  {replay.outcome_comparison.prevented_excess_exposure} {replay.instrument}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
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

            <div className="lg:col-span-6 rounded-lg border border-[#8B7CFF]/40 bg-[#111B2D] p-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#263449] pb-2.5">
                <h3 className="text-sm font-semibold text-[#F1F5F9]">{replay.counterfactual_title}</h3>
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

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-6 rounded-lg border border-[#263449] bg-[#111B2D] p-4">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">
                Current Inspected Event (Step {stepIndex})
              </h3>
              {currentEvent && (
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
              )}
            </div>

            <div className="lg:col-span-6 rounded-lg border border-[#263449] bg-[#111B2D] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-[#39BDF8]" />
                  <h3 className="text-sm font-semibold text-[#F1F5F9]">
                    Simulated L2 Order-Book Snapshot ({replay.simulated_orderbook.instrument})
                  </h3>
                </div>
                <StatusBadge
                  value={replay.simulated_orderbook.liquidity_regime === "THIN_TOP_OF_BOOK" ? "WARNING" : "SUCCESS"}
                />
              </div>
              <p className="mt-1 text-xs text-[#94A3B8]">
                {replay.simulated_orderbook.label} · Mid ${replay.simulated_orderbook.reference_mid_price} · Spread ${replay.simulated_orderbook.spread}
              </p>

              <div className="mt-3 grid grid-cols-2 gap-3 text-xs font-mono">
                <div>
                  <div className="mb-1 text-[10px] uppercase text-[#22C55E]">Simulated Bids</div>
                  <div className="space-y-1">
                    {replay.simulated_orderbook.bids.map((b, i) => (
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
                    {replay.simulated_orderbook.asks.map((a, i) => (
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

          {/* Assumptions & Limitations */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs text-[#94A3B8]">
            <div className="rounded-lg border border-[#263449] bg-[#0B1220] p-4">
              <div className="font-semibold text-[#F1F5F9] mb-1.5">Replay Model Assumptions</div>
              <ul className="list-disc pl-4 space-y-1">
                {replay.assumptions.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-[#263449] bg-[#0B1220] p-4">
              <div className="font-semibold text-[#F1F5F9] mb-1.5">Replay Limitations</div>
              <ul className="list-disc pl-4 space-y-1">
                {replay.limitations.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
