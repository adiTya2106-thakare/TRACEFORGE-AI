import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Check,
  Copy,
  PlugZap,
  RefreshCw,
  Send,
  ShieldAlert,
  Webhook,
} from "lucide-react";
import {
  fetchIntegrationsStatus,
  fetchTradingViewStatus,
  ingestTradingViewAlert,
  testIntegrationConnection,
} from "../api/client";
import { ErrorState, LoadingState } from "../components/EmptyState";
import { StatusBadge } from "../components/StatusBadge";
import { useTraceContext } from "../context/TraceContext";
import type { IntegrationsStatusResponse, TradingViewStatusResponse } from "../types";

export const IntegrationsPage: React.FC = () => {
  const navigate = useNavigate();
  const { setSelectedTraceId, refreshChrome } = useTraceContext();
  const [statusData, setStatusData] = useState<IntegrationsStatusResponse | null>(null);
  const [tvStatus, setTvStatus] = useState<TradingViewStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Local TradingView test tool form
  const [symbol, setSymbol] = useState("BTC-PERP");
  const [action, setAction] = useState<"BUY" | "SELL">("BUY");
  const [qty, setQty] = useState(1);
  const [sendingAlert, setSendingAlert] = useState(false);
  const [lastCreatedTrace, setLastCreatedTrace] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [intRes, tvRes] = await Promise.all([
        fetchIntegrationsStatus(),
        fetchTradingViewStatus(),
      ]);
      setStatusData(intRes);
      setTvStatus(tvRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load integration telemetry");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleTest = async (id: string) => {
    setTestingId(id);
    try {
      await testIntegrationConnection(id);
      await loadAll();
    } finally {
      setTestingId(null);
    }
  };

  const handleCopyPayload = () => {
    if (!tvStatus) return;
    navigator.clipboard.writeText(JSON.stringify(tvStatus.example_alert_payload, null, 2));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleSendLocalAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingAlert(true);
    setError(null);
    try {
      const res = await ingestTradingViewAlert({
        symbol,
        action,
        qty,
        bot_id: "bot_tv_local_test",
        strategy_name: "TradingView Local Verification",
      });
      setLastCreatedTrace(res.trace_id);
      setSelectedTraceId(res.trace_id);
      await loadAll();
      await refreshChrome();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to dispatch local TradingView alert");
    } finally {
      setSendingAlert(false);
    }
  };

  if (loading && !statusData) {
    return <LoadingState message="Checking live Delta Exchange, TradingView, Gemini & SQLite status..." />;
  }
  if (error && !statusData) return <ErrorState message={error} onRetry={loadAll} />;

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-[#B85436]/50 bg-[#B85436]/10 px-4 py-3 text-xs text-[#8F3A20]">
          {error}
        </div>
      )}
      <div className="flex flex-col gap-3 border-b border-[#D9DCD2] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B85436]">
            Live Connectivity &amp; Webhook Centre
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#172B23]">
            Integrations Management
          </h1>
          <p className="mt-1 text-sm text-[#68766D]">
            Live health verification across Delta Exchange India public REST/WebSocket, TradingView
            webhooks, Gemini AI, SQLite, and Delta India Testnet. Never exposes API secrets.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAll}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCD2] bg-white px-3.5 py-2 text-xs font-medium text-[#172B23] hover:bg-[#E8DFCD]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh Status
        </button>
      </div>

      {/* Seven Integration Status Panels */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(statusData?.integrations || []).map((item) => (
          <div
            key={item.id}
            className="flex flex-col justify-between rounded-2xl border border-[#D9DCD2] bg-white p-5 space-y-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PlugZap className="h-4 w-4 text-[#243D32]" />
                  <span className="font-display text-sm font-bold text-[#172B23]">{item.name}</span>
                </div>
                <StatusBadge value={item.status} />
              </div>
              <div className="mt-2 font-mono text-[11px] text-[#68766D] break-all">
                {item.connection_type} · {item.endpoint}
              </div>
              <p className="mt-2 text-xs text-[#172B23]">{item.last_event}</p>
              {item.error_detail && (
                <p className="mt-1.5 rounded bg-[#B85436]/10 px-2.5 py-1.5 font-mono text-[11px] text-[#8F3A20]">
                  {item.error_detail}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[#E8DFCD] pt-3">
              <span className="font-mono text-[11px] text-[#68766D]">
                {item.latency_ms !== null ? `${item.latency_ms} ms` : "Passive"}
              </span>
              {item.testable && (
                <button
                  type="button"
                  disabled={testingId === item.id}
                  onClick={() => handleTest(item.id)}
                  className="rounded-lg bg-[#243D32] px-3 py-1.5 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23] disabled:opacity-50"
                >
                  {testingId === item.id ? "Testing..." : "Test Connection"}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Dedicated TradingView Webhook Integration Panel */}
      {tvStatus && (
        <div className="rounded-2xl border border-[#D9DCD2] bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#D9DCD2] pb-4">
            <div>
              <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#B85436]">
                <Webhook className="h-4 w-4" />
                TradingView Webhook Receiver
              </div>
              <h2 className="mt-1 font-display text-xl font-bold text-[#172B23]">
                Webhook Endpoint, Alert Schema &amp; Local Tester
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                value={tvStatus.actual_external_alert_received ? "LIVE" : "ACTIVE"}
              />
              <span className="rounded-lg border border-[#D9DCD2] bg-[#F4F1E8] px-3 py-1 font-mono text-[11px] text-[#172B23]">
                External alerts: {tvStatus.external_alerts_received} · Local tests:{" "}
                {tvStatus.local_test_alerts_received}
              </span>
            </div>
          </div>

          {!tvStatus.actual_external_alert_received && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#C27D1A]/45 bg-[#E8DFCD] px-4 py-3 text-xs text-[#172B23]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#8F5A10]" />
              <div>
                <strong>No External TradingView Alert Received Yet:</strong> External alerts require
                exposing <span className="font-mono">{tvStatus.webhook_path}</span> over HTTPS on
                ports 80/443 via an isolated reverse proxy/tunnel. Local test alerts dispatched below
                are strictly labeled <span className="font-mono">local_test</span>.
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-6 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold uppercase text-[#243D32]">
                  TradingView Alert JSON Example
                </span>
                <button
                  type="button"
                  onClick={handleCopyPayload}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D9DCD2] bg-[#F4F1E8] px-2.5 py-1 font-mono text-xs text-[#172B23] hover:bg-[#E8DFCD]"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[#243D32]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy Payload"}
                </button>
              </div>
              <pre className="rounded-xl bg-[#243D32] p-4 font-mono text-xs text-[#F4F1E8] overflow-auto">
                {JSON.stringify(tvStatus.example_alert_payload, null, 2)}
              </pre>
              <div className="rounded-xl bg-[#F4F1E8] p-3 text-xs text-[#68766D]">
                <div>
                  <strong>Endpoint:</strong>{" "}
                  <span className="font-mono text-[#172B23]">POST {tvStatus.webhook_path}</span>
                </div>
                <div className="mt-1">{tvStatus.official_requirements.tunnel_note}</div>
              </div>
            </div>

            <form onSubmit={handleSendLocalAlert} className="lg:col-span-6 rounded-xl border border-[#D9DCD2] bg-[#F4F1E8]/60 p-5 space-y-4">
              <h3 className="font-display text-base font-bold text-[#172B23]">
                Dispatch Local Test Webhook Alert
              </h3>
              <p className="text-xs text-[#68766D]">
                Sends a validated TradingView-format payload to{" "}
                <span className="font-mono">{tvStatus.local_test_path}</span>, creates a new SQLite
                trace, and persists history.
              </p>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <label className="block">
                  <span className="font-mono uppercase text-[#68766D]">Symbol</span>
                  <select
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-white px-2.5 py-2 font-mono text-xs"
                  >
                    <option value="BTC-PERP">BTC-PERP</option>
                    <option value="ETH-PERP">ETH-PERP</option>
                    <option value="SOL-PERP">SOL-PERP</option>
                  </select>
                </label>

                <label className="block">
                  <span className="font-mono uppercase text-[#68766D]">Action</span>
                  <select
                    value={action}
                    onChange={(e) => setAction(e.target.value as "BUY" | "SELL")}
                    className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-white px-2.5 py-2 font-mono text-xs"
                  >
                    <option value="BUY">BUY</option>
                    <option value="SELL">SELL</option>
                  </select>
                </label>

                <label className="block">
                  <span className="font-mono uppercase text-[#68766D]">Qty</span>
                  <input
                    type="number"
                    min={0.1}
                    step="any"
                    value={qty}
                    onChange={(e) => setQty(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-white px-2.5 py-2 font-mono text-xs"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={sendingAlert}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#243D32] py-2.5 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sendingAlert ? "Sending Test Alert..." : "Send Local Test Alert"}
              </button>

              {lastCreatedTrace && (
                <div className="flex items-center justify-between rounded-lg border border-[#243D32]/30 bg-[#D8F36A]/45 px-3 py-2 text-xs text-[#172B23]">
                  <span className="font-mono font-semibold">{lastCreatedTrace}</span>
                  <button
                    type="button"
                    onClick={() => navigate(`/app/traces/${lastCreatedTrace}`)}
                    className="font-semibold underline"
                  >
                    Open Trace →
                  </button>
                </div>
              )}
            </form>
          </div>

          {/* Incoming Alert History */}
          {tvStatus.history.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-[#D9DCD2]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F1E8] font-mono text-[10px] uppercase text-[#68766D]">
                  <tr>
                    <th className="px-4 py-2.5">Alert ID</th>
                    <th className="px-4 py-2.5">Source Mode</th>
                    <th className="px-4 py-2.5">Signal</th>
                    <th className="px-4 py-2.5">Validation</th>
                    <th className="px-4 py-2.5">Trace ID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8DFCD] font-mono">
                  {tvStatus.history.slice(0, 8).map((h) => (
                    <tr key={h.alert_id}>
                      <td className="px-4 py-2 text-[#172B23]">{h.alert_id}</td>
                      <td className="px-4 py-2">{h.source_mode}</td>
                      <td className="px-4 py-2">
                        {h.action} {h.qty} {h.symbol}
                      </td>
                      <td className="px-4 py-2">
                        <StatusBadge value={h.validation_status} />
                      </td>
                      <td className="px-4 py-2">
                        {h.trace_id ? (
                          <button
                            type="button"
                            onClick={() => navigate(`/app/traces/${h.trace_id}`)}
                            className="font-semibold text-[#243D32] hover:underline"
                          >
                            {h.trace_id}
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Connection Event Log */}
      <div className="rounded-2xl border border-[#D9DCD2] bg-white overflow-hidden">
        <div className="border-b border-[#D9DCD2] px-6 py-4">
          <h3 className="font-display text-base font-bold text-[#172B23]">
            Integration Connection Event Log
          </h3>
        </div>
        <div className="divide-y divide-[#E8DFCD]">
          {(statusData?.event_logs || []).length === 0 ? (
            <p className="p-6 text-xs text-[#68766D]">
              Click &ldquo;Test Connection&rdquo; on any panel above to record a diagnostic probe.
            </p>
          ) : (
            statusData?.event_logs.map((log) => (
              <div
                key={log.log_id}
                className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 text-xs"
              >
                <div className="flex items-center gap-3">
                  <StatusBadge value={log.status} />
                  <span className="font-mono font-semibold text-[#243D32]">
                    {log.integration_name}
                  </span>
                  <span className="text-[#172B23]">{log.message}</span>
                </div>
                <span className="font-mono text-[11px] text-[#68766D]">{log.created_at}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
