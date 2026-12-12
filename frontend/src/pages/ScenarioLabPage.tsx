import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, FlaskConical, Play, ShieldCheck, Sparkles } from "lucide-react";
import { runCustomSimulation } from "../api/client";
import { StatusBadge } from "../components/StatusBadge";
import { useTraceContext } from "../context/TraceContext";
import type { CustomSimulationRequest, CustomSimulationResponse } from "../types";

const DEFAULT_CONFIG: CustomSimulationRequest = {
  instrument: "BTC-PERP",
  side: "BUY",
  intended_qty: 2,
  webhook_deliveries: 2,
  ack_delay_ms: 4200,
  retry_interval_ms: 1100,
  auth_valid: true,
  rate_limit_hit: false,
  liquidity_profile: "DEEP",
  idempotency_enabled: false,
  idempotency_window_sec: 15,
  bot_id: "bot_tv_btc_custom",
};

export const ScenarioLabPage: React.FC = () => {
  const navigate = useNavigate();
  const { setSelectedTraceId, refreshChrome } = useTraceContext();
  const [config, setConfig] = useState<CustomSimulationRequest>(DEFAULT_CONFIG);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CustomSimulationResponse | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (config.intended_qty <= 0) {
      setError("Intended quantity must be greater than zero.");
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const res = await runCustomSimulation(config);
      setResult(res);
      setSelectedTraceId(res.trace.trace_id);
      await refreshChrome();
      window.dispatchEvent(new CustomEvent("traceforge:refresh"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation execution failed");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-[#D9DCD2] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B85436]">
            Interactive Execution Generator
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#172B23]">
            Scenario Laboratory
          </h1>
          <p className="mt-1 text-sm text-[#68766D]">
            Configure webhook retries, latency delays, authentication validity, rate limits, and
            idempotency windows. The backend generates fresh events, runs forensic investigation,
            and stores a persistent trace in SQLite.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              setConfig({
                ...DEFAULT_CONFIG,
                webhook_deliveries: 2,
                ack_delay_ms: 4200,
                idempotency_enabled: false,
              })
            }
            className="rounded-lg border border-[#D9DCD2] bg-white px-3 py-1.5 text-xs font-medium text-[#172B23] hover:bg-[#E8DFCD]"
          >
            Preset: Phantom Double
          </button>
          <button
            type="button"
            onClick={() =>
              setConfig({
                ...DEFAULT_CONFIG,
                webhook_deliveries: 2,
                ack_delay_ms: 4200,
                idempotency_enabled: true,
                idempotency_window_sec: 15,
              })
            }
            className="rounded-lg border border-[#D9DCD2] bg-white px-3 py-1.5 text-xs font-medium text-[#172B23] hover:bg-[#E8DFCD]"
          >
            Preset: Idempotency Fix
          </button>
          <button
            type="button"
            onClick={() =>
              setConfig({
                ...DEFAULT_CONFIG,
                webhook_deliveries: 1,
                ack_delay_ms: 250,
                auth_valid: false,
              })
            }
            className="rounded-lg border border-[#D9DCD2] bg-white px-3 py-1.5 text-xs font-medium text-[#172B23] hover:bg-[#E8DFCD]"
          >
            Preset: Auth Rejection
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 rounded-2xl border border-[#D9DCD2] bg-white p-6 space-y-5"
        >
          <div className="flex items-center gap-2 font-display text-base font-bold text-[#172B23]">
            <FlaskConical className="h-4 w-4 text-[#243D32]" />
            Simulation Parameters
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="font-mono uppercase text-[#68766D]">Instrument</span>
              <select
                value={config.instrument}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    instrument: e.target.value as CustomSimulationRequest["instrument"],
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 text-xs font-medium text-[#172B23]"
              >
                <option value="BTC-PERP">BTC-PERP</option>
                <option value="ETH-PERP">ETH-PERP</option>
                <option value="SOL-PERP">SOL-PERP</option>
                <option value="BTC-OPT-SIM">BTC-OPT-SIM</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="font-mono uppercase text-[#68766D]">Side &amp; Quantity</span>
              <div className="mt-1 flex gap-2">
                <select
                  value={config.side}
                  onChange={(e) =>
                    setConfig({ ...config, side: e.target.value as "BUY" | "SELL" })
                  }
                  className="rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 text-xs font-medium"
                >
                  <option value="BUY">BUY</option>
                  <option value="SELL">SELL</option>
                </select>
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={100}
                  value={config.intended_qty}
                  onChange={(e) =>
                    setConfig({ ...config, intended_qty: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 font-mono text-xs"
                />
              </div>
            </label>

            <label className="block text-xs">
              <span className="font-mono uppercase text-[#68766D]">Webhook Deliveries (1–5)</span>
              <input
                type="number"
                min={1}
                max={5}
                value={config.webhook_deliveries}
                onChange={(e) =>
                  setConfig({ ...config, webhook_deliveries: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 font-mono text-xs"
              />
            </label>

            <label className="block text-xs">
              <span className="font-mono uppercase text-[#68766D]">Ack Delay (ms)</span>
              <input
                type="number"
                min={50}
                max={15000}
                step={50}
                value={config.ack_delay_ms}
                onChange={(e) =>
                  setConfig({ ...config, ack_delay_ms: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 font-mono text-xs"
              />
            </label>

            <label className="block text-xs">
              <span className="font-mono uppercase text-[#68766D]">Retry Interval (ms)</span>
              <input
                type="number"
                min={100}
                max={10000}
                step={100}
                value={config.retry_interval_ms}
                onChange={(e) =>
                  setConfig({ ...config, retry_interval_ms: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 font-mono text-xs"
              />
            </label>

            <label className="block text-xs">
              <span className="font-mono uppercase text-[#68766D]">Order-Book Liquidity</span>
              <select
                value={config.liquidity_profile}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    liquidity_profile: e.target.value as CustomSimulationRequest["liquidity_profile"],
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 text-xs font-medium"
              >
                <option value="DEEP">DEEP (Full Fill)</option>
                <option value="THIN">THIN (Partial Fill Risk)</option>
                <option value="SLIPPAGE_SHOCK">SLIPPAGE SHOCK</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E8DFCD] bg-[#F4F1E8] p-4 sm:grid-cols-3 text-xs">
            <label className="flex items-center gap-2 font-medium text-[#172B23]">
              <input
                type="checkbox"
                checked={config.auth_valid}
                onChange={(e) => setConfig({ ...config, auth_valid: e.target.checked })}
                className="accent-[#243D32]"
              />
              Auth Signature Valid
            </label>
            <label className="flex items-center gap-2 font-medium text-[#172B23]">
              <input
                type="checkbox"
                checked={config.rate_limit_hit}
                onChange={(e) => setConfig({ ...config, rate_limit_hit: e.target.checked })}
                className="accent-[#243D32]"
              />
              Simulate HTTP 429
            </label>
            <label className="flex items-center gap-2 font-medium text-[#172B23]">
              <input
                type="checkbox"
                checked={config.idempotency_enabled}
                onChange={(e) =>
                  setConfig({ ...config, idempotency_enabled: e.target.checked })
                }
                className="accent-[#243D32]"
              />
              Idempotency Enabled
            </label>
          </div>

          {error && (
            <div className="rounded-lg border border-[#B85436]/50 bg-[#B85436]/10 p-3 text-xs text-[#8F3A20]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={running}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#243D32] py-3 text-sm font-semibold text-[#D8F36A] hover:bg-[#172B23] disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {running ? "Generating & Investigating Execution..." : "Run Simulation"}
          </button>

          <p className="flex items-center gap-1.5 text-[11px] text-[#68766D]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#243D32]" />
            Generates local simulated telemetry only. Never submits real exchange orders.
          </p>
        </form>

        {/* Result Output Column */}
        <div className="lg:col-span-6 space-y-5">
          {result ? (
            <div className="rounded-2xl border border-[#243D32]/30 bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8DFCD] pb-3">
                <div>
                  <div className="font-mono text-[10px] uppercase text-[#B85436]">
                    Simulation Completed &amp; Stored
                  </div>
                  <h2 className="font-mono text-lg font-bold text-[#172B23]">
                    {result.trace.trace_id}
                  </h2>
                </div>
                <StatusBadge value={result.trace.execution_result} size="md" />
              </div>

              <p className="text-sm text-[#172B23]">{result.simulation_summary}</p>

              <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#F4F1E8] p-4 font-mono text-xs">
                <div>
                  <div className="text-[10px] uppercase text-[#68766D]">Intended</div>
                  <div className="mt-1 font-bold text-[#243D32]">
                    {result.trace.expected_qty}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-[#68766D]">Observed</div>
                  <div className="mt-1 font-bold text-[#B85436]">{result.trace.observed_qty}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-[#68766D]">Fault Domain</div>
                  <div className="mt-1 font-bold text-[#172B23]">
                    {result.investigation.fault_domain}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#D9DCD2] bg-[#243D32] p-4 text-xs text-[#F4F1E8] space-y-1.5">
                <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase text-[#D8F36A]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Dynamic Investigation Root Cause ({result.investigation.investigation_mode})
                </div>
                <p className="leading-relaxed text-[#DCE4DF]">
                  {result.investigation.likely_root_cause}
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => navigate(`/app/investigations/${result.trace.trace_id}`)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#243D32] px-4 py-2 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23]"
                >
                  Open Investigation <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/app/timeline/${result.trace.trace_id}`)}
                  className="rounded-lg border border-[#D9DCD2] bg-white px-3.5 py-2 text-xs font-semibold text-[#172B23] hover:bg-[#E8DFCD]"
                >
                  View Execution Graph
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/app/replay/${result.trace.trace_id}`)}
                  className="rounded-lg border border-[#D9DCD2] bg-white px-3.5 py-2 text-xs font-semibold text-[#172B23] hover:bg-[#E8DFCD]"
                >
                  Compare Replay
                </button>
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col justify-center rounded-2xl border border-dashed border-[#D9DCD2] bg-white/75 p-10 text-center">
              <FlaskConical className="mx-auto h-8 w-8 text-[#243D32]" />
              <h3 className="mt-3 font-display text-lg font-bold text-[#172B23]">
                Configure &amp; Run a Custom Execution
              </h3>
              <p className="mt-1.5 text-sm text-[#68766D]">
                Test how turning idempotency ON vs OFF prevents duplicate orders under simulated
                TradingView webhook retries, or inject authentication and HTTP 429 conditions.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
