import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  evaluateSignalGuard,
  fetchDeltaAccountSummary,
  testDeltaAccountConnection,
} from "../api/client";
import { StatusBadge } from "../components/StatusBadge";
import { useTraceContext } from "../context/TraceContext";
import type { DeltaAccountSnapshot, SignalGuardResponse } from "../types";

export const SignalGuardPage: React.FC = () => {
  const navigate = useNavigate();
  const { setSelectedTraceId, refreshChrome } = useTraceContext();

  const [symbol, setSymbol] = useState<"BTCUSD" | "ETHUSD" | "SOLUSD">("BTCUSD");
  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [orderSize, setOrderSize] = useState(2);
  const [slippageBps, setSlippageBps] = useState(15);
  const [dupWindowSec, setDupWindowSec] = useState(30);
  const [webhookAttempt, setWebhookAttempt] = useState(1);
  const [useLiveBook, setUseLiveBook] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [guardError, setGuardError] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<SignalGuardResponse | null>(null);

  // Authenticated Delta Exchange v2 API Key Connector (in-memory only; never saved in browser)
  const [acctEnv, setAcctEnv] = useState<"india_prod" | "india_testnet">("india_prod");
  const [apiKey, setApiKey] = useState("");
  const [apiSecret, setApiSecret] = useState("");
  const [syncTraces, setSyncTraces] = useState(true);
  const [acctLoading, setAcctLoading] = useState(false);
  const [acctData, setAcctData] = useState<DeltaAccountSnapshot | null>(null);

  useEffect(() => {
    fetchDeltaAccountSummary("india_prod")
      .then(setAcctData)
      .catch(() => {});
  }, []);

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    setEvaluating(true);
    setGuardError(null);
    try {
      const res = await evaluateSignalGuard({
        symbol,
        side,
        order_size: orderSize,
        slippage_tolerance_bps: slippageBps,
        duplicate_window_sec: dupWindowSec,
        webhook_attempt: webhookAttempt,
        use_live_delta_book: useLiveBook,
      });
      setVerdict(res);
      setSelectedTraceId(res.trace_id);
      await refreshChrome();
      window.dispatchEvent(new CustomEvent("traceforge:refresh"));
    } catch (err) {
      setGuardError(err instanceof Error ? err.message : "Pre-trade guard evaluation failed");
    } finally {
      setEvaluating(false);
    }
  };

  const handleDeltaAuthSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setAcctLoading(true);
    try {
      const res = await testDeltaAccountConnection({
        api_key: apiKey.trim() || undefined,
        api_secret: apiSecret.trim() || undefined,
        environment: acctEnv,
        sync_traces: syncTraces,
      });
      setAcctData(res);
      if (res.synced_trace_ids.length > 0) {
        setSelectedTraceId(res.synced_trace_ids[0]);
        await refreshChrome();
      }
    } finally {
      setAcctLoading(false);
    }
  };

  const decisionTone =
    verdict?.decision === "BLOCK"
      ? "border-[#B85436] bg-[#B85436]/10 text-[#8F3A20]"
      : verdict?.decision === "RESIZE"
        ? "border-[#C27D1A] bg-[#E8DFCD] text-[#172B23]"
        : "border-[#243D32] bg-[#D8F36A]/45 text-[#172B23]";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-[#D9DCD2] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B85436]">
            Live Delta L2 Execution Firewall &amp; API Key Bridge
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#172B23]">
            Pre-Trade Signal Guard
          </h1>
          <p className="mt-1 text-sm text-[#68766D]">
            Sits between TradingView / Trading Bots and Delta Exchange APIs. Sweeps live Delta L2
            orderbook liquidity and duplicate fingerprints to <strong>ALLOW</strong>,{" "}
            <strong>RESIZE / HEDGE</strong>, or <strong>BLOCK</strong> orders in real time with
            Gemini AI rationale.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setOrderSize(2);
              setWebhookAttempt(1);
              setSlippageBps(20);
            }}
            className="rounded-lg border border-[#D9DCD2] bg-white px-3 py-1.5 text-xs font-medium text-[#172B23] hover:bg-[#E8DFCD]"
          >
            Preset: Safe 2 {symbol}
          </button>
          <button
            type="button"
            onClick={() => {
              setOrderSize(2);
              setWebhookAttempt(2);
            }}
            className="rounded-lg border border-[#B85436]/40 bg-white px-3 py-1.5 text-xs font-medium text-[#B85436] hover:bg-[#B85436]/10"
          >
            Preset: Duplicate Retry (BLOCK)
          </button>
          <button
            type="button"
            onClick={() => {
              setOrderSize(25000);
              setSlippageBps(5);
              setWebhookAttempt(1);
            }}
            className="rounded-lg border border-[#D9DCD2] bg-white px-3 py-1.5 text-xs font-medium text-[#172B23] hover:bg-[#E8DFCD]"
          >
            Preset: Thin Book Whale (RESIZE)
          </button>
        </div>
      </div>

      {/* Interactive Order Guard Evaluator + Live Verdict */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleEvaluate}
          className="lg:col-span-5 rounded-2xl border border-[#D9DCD2] bg-white p-6 space-y-4"
        >
          <div className="flex items-center gap-2 font-display text-base font-bold text-[#172B23]">
            <ShieldAlert className="h-4 w-4 text-[#243D32]" />
            Incoming Trading Signal / Order Intent
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="block">
              <span className="font-mono uppercase text-[#68766D]">Delta Instrument</span>
              <select
                value={symbol}
                onChange={(e) => setSymbol(e.target.value as "BTCUSD" | "ETHUSD" | "SOLUSD")}
                className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 font-mono text-xs"
              >
                <option value="BTCUSD">BTCUSD</option>
                <option value="ETHUSD">ETHUSD</option>
                <option value="SOLUSD">SOLUSD</option>
              </select>
            </label>

            <label className="block">
              <span className="font-mono uppercase text-[#68766D]">Order Side</span>
              <select
                value={side}
                onChange={(e) => setSide(e.target.value as "BUY" | "SELL")}
                className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 font-mono text-xs"
              >
                <option value="BUY">BUY</option>
                <option value="SELL">SELL</option>
              </select>
            </label>

            <label className="block">
              <span className="font-mono uppercase text-[#68766D]">Order Size (Contracts/Units)</span>
              <input
                type="number"
                step="any"
                min={0.1}
                max={50000}
                value={orderSize}
                onChange={(e) => setOrderSize(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 font-mono text-xs"
              />
            </label>

            <label className="block">
              <span className="font-mono uppercase text-[#68766D]">Max Slippage (bps)</span>
              <input
                type="number"
                min={1}
                max={500}
                value={slippageBps}
                onChange={(e) => setSlippageBps(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 font-mono text-xs"
              />
            </label>

            <label className="block">
              <span className="font-mono uppercase text-[#68766D]">Webhook Delivery Attempt</span>
              <select
                value={webhookAttempt}
                onChange={(e) => setWebhookAttempt(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 font-mono text-xs"
              >
                <option value={1}>#1 Initial Signal</option>
                <option value={2}>#2 Duplicate Retry (within window)</option>
              </select>
            </label>

            <label className="block">
              <span className="font-mono uppercase text-[#68766D]">Idempotency Window (s)</span>
              <input
                type="number"
                min={5}
                max={300}
                value={dupWindowSec}
                onChange={(e) => setDupWindowSec(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 font-mono text-xs"
              />
            </label>
          </div>

          <label className="flex items-center gap-2 rounded-xl border border-[#E8DFCD] bg-[#F4F1E8] px-3 py-2.5 text-xs font-medium text-[#172B23]">
            <input
              type="checkbox"
              checked={useLiveBook}
              onChange={(e) => setUseLiveBook(e.target.checked)}
              className="accent-[#243D32]"
            />
            Sweep Live Delta Exchange India L2 Orderbook
          </label>

          {guardError && (
            <div className="rounded-lg border border-[#B85436]/50 bg-[#B85436]/10 p-3 text-xs text-[#8F3A20]">
              {guardError}
            </div>
          )}

          <button
            type="submit"
            disabled={evaluating}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#243D32] py-3 text-sm font-semibold text-[#D8F36A] hover:bg-[#172B23] disabled:opacity-50"
          >
            <Activity className="h-4 w-4" />
            {evaluating ? "Sweeping Delta L2 & Evaluating..." : "Evaluate Signal on Live Delta L2"}
          </button>
        </form>

        {/* Verdict & Live Orderbook Analysis */}
        <div className="lg:col-span-7">
          {verdict ? (
            <div className="rounded-2xl border border-[#D9DCD2] bg-white p-6 space-y-5">
              <div className={`rounded-xl border p-4 ${decisionTone}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-mono text-xs font-bold uppercase tracking-wider">
                    Guard Decision · {verdict.reason_code}
                  </div>
                  <StatusBadge value={verdict.decision} size="md" />
                </div>
                <div className="mt-1 font-display text-2xl font-bold">
                  {verdict.decision}: {verdict.requested_size} → {verdict.recommended_size}{" "}
                  {verdict.market_context.symbol}
                </div>
                <p className="mt-1 text-xs leading-relaxed">{verdict.rule_summary}</p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono text-xs">
                <div className="rounded-xl bg-[#F4F1E8] p-3">
                  <div className="text-[10px] uppercase text-[#68766D]">Live Delta Price</div>
                  <div className="mt-1 font-bold text-[#172B23]">
                    ${verdict.market_context.last_price.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F4F1E8] p-3">
                  <div className="text-[10px] uppercase text-[#68766D]">Estimated VWAP</div>
                  <div className="mt-1 font-bold text-[#243D32]">
                    ${verdict.market_context.sweep.estimated_vwap.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F4F1E8] p-3">
                  <div className="text-[10px] uppercase text-[#68766D]">Est. Slippage</div>
                  <div className="mt-1 font-bold text-[#B85436]">
                    {verdict.market_context.sweep.estimated_slippage_bps} bps
                  </div>
                </div>
                <div className="rounded-xl bg-[#F4F1E8] p-3">
                  <div className="text-[10px] uppercase text-[#68766D]">Protected Value</div>
                  <div className="mt-1 font-bold text-[#243D32]">
                    ${verdict.protected_notional_usd.toLocaleString()}
                  </div>
                </div>
              </div>

              {verdict.hedge_suggestion && (
                <div className="rounded-xl border border-[#C27D1A]/40 bg-[#E8DFCD] p-3.5 text-xs text-[#172B23]">
                  <strong>Hedge / Split Advisory:</strong> {verdict.hedge_suggestion.action}
                </div>
              )}

              <div className="rounded-xl bg-[#243D32] p-4 text-xs text-[#F4F1E8] space-y-1.5">
                <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase text-[#D8F36A]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Live AI Firewall Rationale ({verdict.ai_mode})
                </div>
                <p className="leading-relaxed text-[#DCE4DF]">{verdict.ai_explanation}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8DFCD] pt-4">
                <span className="font-mono text-xs text-[#68766D]">
                  Persisted Trace: <strong className="text-[#172B23]">{verdict.trace_id}</strong>
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/app/timeline/${verdict.trace_id}`)}
                    className="rounded-lg border border-[#D9DCD2] bg-white px-3 py-1.5 text-xs font-semibold text-[#172B23] hover:bg-[#E8DFCD]"
                  >
                    Execution Graph
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/app/investigations/${verdict.trace_id}`)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#243D32] px-3.5 py-1.5 text-xs font-semibold text-[#D8F36A]"
                  >
                    Open Investigation <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col justify-center rounded-2xl border border-dashed border-[#D9DCD2] bg-white/80 p-10 text-center">
              <ShieldCheck className="mx-auto h-9 w-9 text-[#243D32]" />
              <h3 className="mt-3 font-display text-lg font-bold text-[#172B23]">
                Test Real-Time Signal Interception on Live Delta L2 Liquidity
              </h3>
              <p className="mt-1.5 text-sm text-[#68766D]">
                Click <strong>Evaluate Signal on Live Delta L2</strong> to sweep real Delta Exchange
                India order-book depth, check duplicate hashes, and generate a dynamic{" "}
                <strong>ALLOW / RESIZE / BLOCK</strong> decision backed by Gemini AI.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Authenticated Delta Exchange v2 API Key Connector */}
      <div className="rounded-2xl border border-[#D9DCD2] bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E8DFCD] pb-4">
          <div>
            <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#243D32]">
              <KeyRound className="h-4 w-4 text-[#B85436]" />
              Signed Delta Exchange v2 API Connector (HMAC-SHA256 · Read-Only)
            </div>
            <h2 className="mt-1 font-display text-xl font-bold text-[#172B23]">
              Authenticate Your Delta Exchange Account &amp; Sync Real Orders/Fills
            </h2>
            <p className="mt-1 text-xs text-[#68766D]">
              Connects to <span className="font-mono">api.india.delta.exchange</span> or{" "}
              <span className="font-mono">cdn-ind.testnet.deltaex.org</span> using official Delta v2
              signatures (<span className="font-mono">GET /v2/wallet/balances, /v2/orders, /v2/fills</span>
              ). Keys submitted here stay strictly in memory for the single probe and are never saved.
            </p>
          </div>
          {acctData && (
            <StatusBadge value={acctData.authenticated ? "CONNECTED" : "OFFLINE"} size="md" />
          )}
        </div>

        <form onSubmit={handleDeltaAuthSync} className="grid grid-cols-1 gap-3 md:grid-cols-5 items-end text-xs">
          <label className="block">
            <span className="font-mono uppercase text-[#68766D]">Environment</span>
            <select
              value={acctEnv}
              onChange={(e) => setAcctEnv(e.target.value as "india_prod" | "india_testnet")}
              className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 font-mono text-xs"
            >
              <option value="india_prod">Delta India (Live API)</option>
              <option value="india_testnet">Delta India Testnet</option>
            </select>
          </label>
          <label className="block">
            <span className="font-mono uppercase text-[#68766D]">API Key (Read-Only)</span>
            <input
              type="text"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Or leave blank to use Render env"
              className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 font-mono text-xs"
            />
          </label>
          <label className="block">
            <span className="font-mono uppercase text-[#68766D]">API Secret</span>
            <input
              type="password"
              value={apiSecret}
              onChange={(e) => setApiSecret(e.target.value)}
              placeholder="In-memory HMAC signing only"
              className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 font-mono text-xs"
            />
          </label>
          <label className="flex items-center gap-2 rounded-lg border border-[#D9DCD2] bg-[#F4F1E8] px-3 py-2 font-medium text-[#172B23]">
            <input
              type="checkbox"
              checked={syncTraces}
              onChange={(e) => setSyncTraces(e.target.checked)}
              className="accent-[#243D32]"
            />
            Import Orders as Traces
          </label>
          <button
            type="submit"
            disabled={acctLoading}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#243D32] px-4 py-2 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${acctLoading ? "animate-spin" : ""}`} />
            {acctLoading ? "Authenticating..." : "Test & Sync Delta API"}
          </button>
        </form>

        {acctData && acctData.error && (
          <div className="rounded-xl border border-[#E8DFCD] bg-[#F4F1E8] p-3 text-xs text-[#68766D]">
            {acctData.error}
          </div>
        )}

        {acctData && acctData.authenticated && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
            <div className="rounded-xl bg-[#F4F1E8] p-4">
              <div className="font-mono text-[10px] uppercase text-[#68766D]">Wallet Assets</div>
              <div className="mt-1 font-display text-lg font-bold text-[#172B23]">
                {acctData.balances.length} Balances ({acctData.latency_ms} ms)
              </div>
            </div>
            <div className="rounded-xl bg-[#F4F1E8] p-4">
              <div className="font-mono text-[10px] uppercase text-[#68766D]">Orders / Fills Fetched</div>
              <div className="mt-1 font-display text-lg font-bold text-[#172B23]">
                {acctData.recent_orders.length} Orders · {acctData.recent_fills.length} Fills
              </div>
            </div>
            <div className="rounded-xl bg-[#D8F36A]/45 p-4">
              <div className="font-mono text-[10px] uppercase text-[#172B23]">Synced Trace IDs</div>
              <div className="mt-1 font-mono text-xs font-semibold text-[#172B23]">
                {acctData.synced_trace_ids.length > 0
                  ? acctData.synced_trace_ids.join(", ")
                  : "Authenticated (0 recent orders to import)"}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
