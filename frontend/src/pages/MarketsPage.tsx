import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CandlestickChart,
  CheckCircle2,
  RefreshCw,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  fetchMarketCandles,
  fetchMarketSnapshot,
  testDeltaRest,
  testDeltaWs,
} from "../api/client";
import { ErrorState, LoadingState } from "../components/EmptyState";
import { StatusBadge } from "../components/StatusBadge";
import { useTraceContext } from "../context/TraceContext";
import type { MarketCandle, MarketSnapshotResponse } from "../types";

const SYMBOLS = ["BTCUSD", "ETHUSD", "SOLUSD"];

export const MarketsPage: React.FC = () => {
  const { liveTickers, offlineFallbackMode, setOfflineFallbackMode } = useTraceContext();
  const [symbol, setSymbol] = useState("BTCUSD");
  const [resolution, setResolution] = useState("5m");
  const [snapshot, setSnapshot] = useState<MarketSnapshotResponse | null>(null);
  const [candles, setCandles] = useState<MarketCandle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    rest?: { ok: boolean; latency_ms: number | null; detail: string; price?: number | null };
    ws?: { ok: boolean; latency_ms: number | null; detail: string };
  }>({});
  const [testingConn, setTestingConn] = useState(false);

  const loadMarketData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [snap, cndl] = await Promise.all([
        fetchMarketSnapshot(symbol, true),
        fetchMarketCandles(symbol, resolution, 4),
      ]);
      setSnapshot(snap);
      setCandles(cndl.candles || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch Delta Exchange data");
    } finally {
      setLoading(false);
    }
  }, [symbol, resolution]);

  useEffect(() => {
    loadMarketData();
  }, [loadMarketData]);

  const handleTestConnection = async () => {
    setTestingConn(true);
    try {
      const [r, w] = await Promise.all([testDeltaRest(symbol), testDeltaWs()]);
      setTestResult({
        rest: {
          ok: Boolean(r.available),
          latency_ms: r.latency_ms,
          detail: r.available
            ? `${r.source_label} (${r.symbol} @ $${r.last_price})`
            : String(r.error || "Unavailable"),
          price: r.last_price,
        },
        ws: {
          ok: Boolean(w.connected ?? w.ok ?? w.is_connected),
          latency_ms: w.latency_ms ?? null,
          detail:
            w.connected || w.ok || w.is_connected
              ? `${w.endpoint || "wss://socket.india.delta.exchange"} · live stream verified (${w.sample_message?.symbol || "BTCUSD"})`
              : String(w.error || w.last_error || "WebSocket test failed"),
        },
      });
      await loadMarketData();
    } finally {
      setTestingConn(false);
    }
  };

  if (loading && !snapshot) {
    return <LoadingState message={`Connecting to Delta Exchange India (${symbol})...`} />;
  }
  if (error && !snapshot) {
    return <ErrorState message={error} onRetry={loadMarketData} />;
  }

  const wsTicker = liveTickers[symbol];
  const showingFallback =
    offlineFallbackMode || (!snapshot?.is_live && Boolean(snapshot?.recorded_fallback));
  const activeSnap =
    showingFallback && snapshot?.recorded_fallback
      ? {
          ...snapshot,
          last_price: snapshot.recorded_fallback.last_price,
          best_bid: snapshot.recorded_fallback.best_bid,
          best_ask: snapshot.recorded_fallback.best_ask,
          spread: snapshot.recorded_fallback.spread,
          bids: snapshot.recorded_fallback.bids,
          asks: snapshot.recorded_fallback.asks,
          recent_trades: snapshot.recorded_fallback.recent_trades,
          captured_at: snapshot.recorded_fallback.captured_at,
          is_live: false,
        }
      : snapshot;

  const displayPrice =
    !showingFallback && wsTicker?.mark_price
      ? wsTicker.mark_price
      : activeSnap?.last_price ?? null;
  const displayBid =
    !showingFallback && wsTicker?.best_bid ? wsTicker.best_bid : activeSnap?.best_bid ?? null;
  const displayAsk =
    !showingFallback && wsTicker?.best_ask ? wsTicker.best_ask : activeSnap?.best_ask ?? null;

  const maxDepth = Math.max(
    1,
    ...(activeSnap?.bids || []).map((b) => Number(b.size || 0)),
    ...(activeSnap?.asks || []).map((a) => Number(a.size || 0))
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#D9DCD2] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B85436]">
            Delta Exchange India · Public Market Telemetry
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#172B23]">
            Live Market Intelligence
          </h1>
          <p className="mt-1 text-sm text-[#68766D]">
            Public REST (<span className="font-mono">api.india.delta.exchange</span>) and live
            WebSocket (<span className="font-mono">socket.india.delta.exchange</span>). Zero private
            credentials required.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-[#D9DCD2] bg-white p-1">
            {SYMBOLS.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => setSymbol(sym)}
                className={`rounded-md px-3 py-1 font-mono text-xs font-semibold transition-colors ${
                  symbol === sym
                    ? "bg-[#243D32] text-[#D8F36A]"
                    : "text-[#68766D] hover:text-[#172B23]"
                }`}
              >
                {sym}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testingConn}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#243D32] px-4 py-2 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23] disabled:opacity-50"
          >
            <Activity className="h-3.5 w-3.5" />
            {testingConn ? "Testing Delta..." : "Test Delta Connection"}
          </button>

          <button
            type="button"
            onClick={() => setOfflineFallbackMode(!offlineFallbackMode)}
            className={`rounded-lg border px-3 py-2 text-xs font-medium ${
              offlineFallbackMode
                ? "border-[#B85436] bg-[#B85436]/12 text-[#8F3A20]"
                : "border-[#D9DCD2] bg-white text-[#172B23] hover:bg-[#E8DFCD]"
            }`}
          >
            {offlineFallbackMode ? "Using Offline Snapshot" : "Simulate Offline Mode"}
          </button>

          <button
            type="button"
            onClick={loadMarketData}
            className="rounded-lg border border-[#D9DCD2] bg-white p-2 text-[#172B23] hover:bg-[#E8DFCD]"
            title="Refresh snapshot"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Explicit Connection or Offline Warning Banner */}
      {showingFallback ? (
        <div className="flex items-start gap-3 rounded-xl border border-[#C27D1A]/50 bg-[#E8DFCD] px-4 py-3 text-xs text-[#172B23]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#8F5A10]" />
          <div>
            <strong>RECORDED FALLBACK SNAPSHOT ACTIVE (NOT LIVE):</strong>{" "}
            {snapshot?.error
              ? `Live venue unreachable (${snapshot.error}). `
              : "Offline Demo Fallback Mode enabled. "}
            Showing persisted market snapshot captured at {activeSnap?.captured_at || "earlier session"}.
          </div>
        </div>
      ) : snapshot?.is_live ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#243D32]/25 bg-[#D8F36A]/45 px-4 py-2.5 text-xs text-[#172B23]">
          <span className="flex items-center gap-2 font-medium">
            <Wifi className="h-4 w-4 text-[#243D32]" />
            <strong>LIVE DELTA EXCHANGE INDIA FEED:</strong> Verified REST latency{" "}
            <span className="font-mono">{snapshot.latency_ms ?? "—"} ms</span> · WebSocket state:{" "}
            <span className="font-mono">
              {snapshot.ws_status?.connection_state || "connecting"}
            </span>
          </span>
          <span className="font-mono text-[11px]">
            Last WS message: {snapshot.ws_status?.last_message_at || "awaiting tick"}
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-xl border border-[#B85436]/40 bg-[#B85436]/10 px-4 py-3 text-xs text-[#8F3A20]">
          <WifiOff className="h-4 w-4" />
          <span>
            Live Delta feed disconnected ({snapshot?.error || "no response"}). Never displaying
            fabricated prices as live data.
          </span>
        </div>
      )}

      {/* Test Connection Output */}
      {(testResult.rest || testResult.ws) && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {testResult.rest && (
            <div className="rounded-xl border border-[#D9DCD2] bg-white p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono font-semibold uppercase text-[#243D32]">
                  Delta Public REST Probe
                </span>
                <StatusBadge value={testResult.rest.ok ? "CONNECTED" : "FAILED"} />
              </div>
              <p className="mt-1.5 font-mono text-[#68766D]">{testResult.rest.detail}</p>
              <p className="mt-1 font-mono text-[#172B23]">
                Latency: {testResult.rest.latency_ms ?? "—"} ms
              </p>
            </div>
          )}
          {testResult.ws && (
            <div className="rounded-xl border border-[#D9DCD2] bg-white p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono font-semibold uppercase text-[#243D32]">
                  Delta Public WebSocket Probe
                </span>
                <StatusBadge value={testResult.ws.ok ? "CONNECTED" : "FAILED"} />
              </div>
              <p className="mt-1.5 font-mono text-[#68766D]">{testResult.ws.detail}</p>
              <p className="mt-1 font-mono text-[#172B23]">
                Handshake Latency: {testResult.ws.latency_ms ?? "—"} ms
              </p>
            </div>
          )}
        </div>
      )}

      {/* Ticker Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-xl border border-[#D9DCD2] bg-white p-4">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#68766D]">
            {symbol} Mark / Last
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#172B23]">
            {displayPrice !== null ? `$${displayPrice.toLocaleString()}` : "—"}
          </div>
          <div className="mt-1 text-xs text-[#68766D]">
            {activeSnap?.price_change_24h_pct !== null && activeSnap?.price_change_24h_pct !== undefined
              ? `24h: ${activeSnap.price_change_24h_pct > 0 ? "+" : ""}${activeSnap.price_change_24h_pct.toFixed(2)}%`
              : activeSnap?.source_label}
          </div>
        </div>

        <div className="rounded-xl border border-[#D9DCD2] bg-white p-4">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#68766D]">Best Bid</div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#243D32]">
            {displayBid !== null ? `$${displayBid.toLocaleString()}` : "—"}
          </div>
          <div className="mt-1 text-xs text-[#68766D]">Top L2 bid quote</div>
        </div>

        <div className="rounded-xl border border-[#D9DCD2] bg-white p-4">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#68766D]">Best Ask</div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#B85436]">
            {displayAsk !== null ? `$${displayAsk.toLocaleString()}` : "—"}
          </div>
          <div className="mt-1 text-xs text-[#68766D]">Top L2 ask quote</div>
        </div>

        <div className="rounded-xl border border-[#D9DCD2] bg-white p-4">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#68766D]">Spread</div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#172B23]">
            {displayBid !== null && displayAsk !== null
              ? `$${(displayAsk - displayBid).toFixed(2)}`
              : activeSnap?.spread !== null && activeSnap?.spread !== undefined
                ? `$${activeSnap.spread}`
                : "—"}
          </div>
          <div className="mt-1 text-xs text-[#68766D]">Exchange timestamp checked</div>
        </div>

        <div className="rounded-xl border border-[#D9DCD2] bg-white p-4">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#68766D]">
            WebSocket Health
          </div>
          <div className="mt-2 flex items-center gap-2">
            <StatusBadge
              value={
                showingFallback
                  ? "STALE"
                  : snapshot?.ws_status?.is_connected
                    ? "LIVE"
                    : "DISCONNECTED"
              }
            />
          </div>
          <div className="mt-2 font-mono text-[11px] text-[#68766D]">
            Reconnects: {snapshot?.ws_status?.reconnect_attempts ?? 0}
          </div>
        </div>
      </div>

      {/* Price Chart + Order Book Depth */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-2xl border border-[#D9DCD2] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 font-display text-base font-semibold text-[#172B23]">
                <CandlestickChart className="h-4 w-4 text-[#243D32]" />
                {symbol} Market Price History ({resolution})
              </h3>
              <p className="text-xs text-[#68766D]">
                Historical OHLC close curve from Delta Exchange India REST API
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-[#D9DCD2] bg-[#F4F1E8] p-0.5">
              {["1m", "5m", "15m"].map((res) => (
                <button
                  key={res}
                  type="button"
                  onClick={() => setResolution(res)}
                  className={`rounded px-2.5 py-1 font-mono text-[11px] font-medium ${
                    resolution === res ? "bg-[#243D32] text-[#D8F36A]" : "text-[#68766D]"
                  }`}
                >
                  {res}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 h-72">
            {candles.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-xl bg-[#F4F1E8] text-xs text-[#68766D]">
                Historical candles unavailable in offline mode.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={candles}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8DFCD" />
                  <XAxis dataKey="label" stroke="#68766D" fontSize={11} />
                  <YAxis
                    stroke="#68766D"
                    fontSize={11}
                    domain={["auto", "auto"]}
                    tickFormatter={(v) => `$${Number(v).toLocaleString()}`}
                  />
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
                    dataKey="close"
                    stroke="#243D32"
                    strokeWidth={2}
                    fill="#D8F36A"
                    fillOpacity={0.35}
                    name="Close Price"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Order-book L2 Depth */}
        <div className="lg:col-span-5 rounded-2xl border border-[#D9DCD2] bg-white p-6">
          <h3 className="font-display text-base font-semibold text-[#172B23]">
            Level-2 Order Book Depth ({symbol})
          </h3>
          <p className="text-xs text-[#68766D]">Top bids and asks from Delta Exchange snapshot</p>

          <div className="mt-4 space-y-4">
            <div>
              <div className="mb-1.5 flex justify-between font-mono text-[10px] uppercase text-[#B85436]">
                <span>Asks (Sell Liquidity)</span>
                <span>Size</span>
              </div>
              <div className="space-y-1">
                {(activeSnap?.asks || []).slice(0, 5).map((a, idx) => {
                  const pct = Math.min(100, (Number(a.size || 0) / maxDepth) * 100);
                  return (
                    <div
                      key={idx}
                      className="relative flex items-center justify-between overflow-hidden rounded border border-[#E8DFCD] px-2.5 py-1 font-mono text-xs"
                    >
                      <div
                        className="absolute inset-y-0 right-0 bg-[#B85436]/12"
                        style={{ width: `${pct}%` }}
                      />
                      <span className="relative text-[#B85436] font-semibold">
                        ${a.price?.toLocaleString()}
                      </span>
                      <span className="relative text-[#172B23]">{a.size}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex justify-between font-mono text-[10px] uppercase text-[#243D32]">
                <span>Bids (Buy Liquidity)</span>
                <span>Size</span>
              </div>
              <div className="space-y-1">
                {(activeSnap?.bids || []).slice(0, 5).map((b, idx) => {
                  const pct = Math.min(100, (Number(b.size || 0) / maxDepth) * 100);
                  return (
                    <div
                      key={idx}
                      className="relative flex items-center justify-between overflow-hidden rounded border border-[#E8DFCD] px-2.5 py-1 font-mono text-xs"
                    >
                      <div
                        className="absolute inset-y-0 right-0 bg-[#D8F36A]/45"
                        style={{ width: `${pct}%` }}
                      />
                      <span className="relative text-[#243D32] font-semibold">
                        ${b.price?.toLocaleString()}
                      </span>
                      <span className="relative text-[#172B23]">{b.size}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Public Trades & Last WS Message */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-2xl border border-[#D9DCD2] bg-white overflow-hidden">
          <div className="border-b border-[#D9DCD2] px-6 py-4">
            <h3 className="font-display text-base font-semibold text-[#172B23]">
              Recent Market Trades ({symbol})
            </h3>
            <p className="text-xs text-[#68766D]">Public venue prints (contextual telemetry only)</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F1E8] font-mono text-[10px] uppercase text-[#68766D]">
                <tr>
                  <th className="px-4 py-2.5">Symbol</th>
                  <th className="px-4 py-2.5">Price</th>
                  <th className="px-4 py-2.5">Size</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DFCD] font-mono">
                {(activeSnap?.recent_trades || []).slice(0, 8).map((t, idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-2 text-[#172B23] font-semibold">{t.symbol}</td>
                    <td className="px-4 py-2 text-[#243D32]">${t.price?.toLocaleString()}</td>
                    <td className="px-4 py-2 text-[#172B23]">{t.size}</td>
                    <td className="px-4 py-2 text-[#68766D]">
                      {t.buyer_role || t.seller_role || "—"}
                    </td>
                    <td className="px-4 py-2 text-[#68766D]">{t.timestamp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-[#D9DCD2] bg-[#243D32] p-6 text-[#F4F1E8]">
          <div className="flex items-center gap-2 font-mono text-xs uppercase text-[#D8F36A]">
            <CheckCircle2 className="h-4 w-4" />
            Latest Raw WebSocket Frame
          </div>
          <p className="mt-1 text-xs text-[#C7D3CC]">
            Endpoint: <span className="font-mono">{snapshot?.ws_status?.endpoint}</span>
          </p>
          <pre className="mt-3 max-h-60 overflow-auto rounded-xl bg-[#172B23] p-3 font-mono text-[11px] text-[#DCE4DF]">
            {JSON.stringify(
              snapshot?.ws_status?.last_message_preview || {
                status: "Waiting for next frame",
                fallback_captured_at: activeSnap?.captured_at,
              },
              null,
              2
            )}
          </pre>
        </div>
      </div>
    </div>
  );
};
