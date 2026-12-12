import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Database,
  ExternalLink,
  PlugZap,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  fetchAdapterExamples,
  fetchHealth,
  fetchSettings,
  ingestTradingViewAlert,
  loadDemoScenarios,
  resetDemoScenarios,
  updateSettings,
} from "../api/client";
import type { AppSettings, HealthResponse } from "../types";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ErrorState, LoadingState } from "../components/EmptyState";

export const SettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [adapterExamples, setAdapterExamples] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, s, ex] = await Promise.all([
        fetchHealth(),
        fetchSettings(),
        fetchAdapterExamples(),
      ]);
      setHealth(h);
      setSettings(s);
      setAdapterExamples(ex);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load system settings.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setBusy(true);
    setBanner(null);
    try {
      const updated = await updateSettings({
        investigation_mode: settings.investigation_mode,
        idempotency_window_sec: settings.idempotency_window_sec,
        latency_warning_threshold_ms: settings.latency_warning_threshold_ms,
        slippage_warning_bps: settings.slippage_warning_bps,
        judge_demo_mode: settings.judge_demo_mode,
      });
      setSettings(updated);
      setBanner("Diagnostic configuration saved to SQLite.");
      window.dispatchEvent(new CustomEvent("traceforge:refresh"));
    } finally {
      setBusy(false);
    }
  };

  const handleLoadDemo = async () => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await loadDemoScenarios(false);
      setBanner(res.message);
      await load();
      window.dispatchEvent(new CustomEvent("traceforge:refresh"));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async () => {
    setBusy(true);
    setBanner(null);
    try {
      await resetDemoScenarios();
      setConfirmReset(false);
      setBanner("All stored traces, incidents, investigations, replays, and reports have been cleared.");
      await load();
      window.dispatchEvent(new CustomEvent("traceforge:refresh"));
    } finally {
      setBusy(false);
    }
  };

  const handleTestAdapterIngest = async () => {
    if (!adapterExamples?.tradingview_webhook_example) return;
    setBusy(true);
    try {
      const uniqueExample = {
        ...adapterExamples.tradingview_webhook_example,
        signal_id: `sig_tv_adapter_${Date.now().toString().slice(-5)}`,
      };
      const res = await ingestTradingViewAlert(uniqueExample);
      setBanner(`Adapter ingested TradingView alert into trace ${res.trace_id}.`);
      await load();
      window.dispatchEvent(new CustomEvent("traceforge:refresh"));
      navigate(`/traces/${res.trace_id}`);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingState message="Loading system configuration & safety policy..." />;
  if (error || !health || !settings) {
    return <ErrorState message={error || "Health endpoint unreachable."} onRetry={load} />;
  }

  const policy = health.safety_policy;
  const guards = [
    { label: "Read-Only Diagnostic Mode", value: policy.read_only_mode, expected: true },
    { label: "Can Place Real Exchange Orders", value: policy.can_place_real_orders, expected: false },
    { label: "Can Modify Live Positions", value: policy.can_modify_positions, expected: false },
    { label: "Can Cancel Exchange Orders", value: policy.can_cancel_orders, expected: false },
    { label: "Can Access Real Exchange Credentials", value: policy.can_access_real_exchange, expected: false },
    { label: "Can Auto-Modify Bot Config", value: policy.can_auto_modify_bot_config, expected: false },
    { label: "Requires Human Approval for Any Change", value: policy.requires_human_approval_for_changes, expected: true },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">
          Settings, Safety & Integration Readiness
        </h1>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Persistent diagnostic thresholds, read-only guardrails, demo dataset controls, and simulated AlgoHub adapters.
        </p>
      </div>

      {banner && (
        <div className="rounded-lg border border-[#39BDF8]/40 bg-[#39BDF8]/10 px-4 py-3 text-xs text-[#F1F5F9]">
          {banner}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Persistent Diagnostic Configuration */}
        <form onSubmit={handleSaveSettings} className="rounded-lg border border-[#263449] bg-[#111B2D] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#F1F5F9]">
              Diagnostic Engine Configuration (Persisted)
            </h2>
            <span className="font-mono text-[10px] text-[#39BDF8]">SQLITE_PERSISTED</span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[#94A3B8] mb-1">Investigation Mode</label>
              <select
                value={settings.investigation_mode}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    investigation_mode: e.target.value as AppSettings["investigation_mode"],
                  })
                }
                className="w-full rounded border border-[#263449] bg-[#0B1220] px-3 py-1.5 text-[#F1F5F9]"
              >
                <option
                  value="GEMINI_EVIDENCE_GROUNDED"
                  disabled={!settings.gemini_configured}
                >
                  GEMINI_EVIDENCE_GROUNDED ({settings.gemini_model}) {!settings.gemini_configured ? "— Set GEMINI_API_KEY in backend/.env" : ""}
                </option>
                <option value="DETERMINISTIC_FALLBACK">DETERMINISTIC_FALLBACK (Automatic Rule Engine)</option>
                <option value="DETERMINISTIC_RULES_ONLY">DETERMINISTIC_RULES_ONLY (Force Offline Rules)</option>
              </select>
              <p className="mt-1 text-[11px] text-[#94A3B8]">
                {settings.gemini_configured
                  ? `Google Gemini SDK active (${settings.gemini_model}). API key remains server-side only.`
                  : "Gemini key not set: running cleanly in deterministic fallback. Add GEMINI_API_KEY in backend/.env from Google AI Studio to enable Gemini."}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[#94A3B8] mb-1">Idempotency Window (s)</label>
                <input
                  type="number"
                  min={1}
                  max={3600}
                  value={settings.idempotency_window_sec}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      idempotency_window_sec: parseInt(e.target.value, 10) || 30,
                    })
                  }
                  className="w-full rounded border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 font-mono text-[#F1F5F9]"
                />
              </div>

              <div>
                <label className="block text-[#94A3B8] mb-1">Latency Warn (ms)</label>
                <input
                  type="number"
                  min={100}
                  max={60000}
                  step={100}
                  value={settings.latency_warning_threshold_ms}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      latency_warning_threshold_ms: parseInt(e.target.value, 10) || 2000,
                    })
                  }
                  className="w-full rounded border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 font-mono text-[#F1F5F9]"
                />
              </div>

              <div>
                <label className="block text-[#94A3B8] mb-1">Slippage Warn (bps)</label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  step={1}
                  value={settings.slippage_warning_bps}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      slippage_warning_bps: parseFloat(e.target.value) || 25,
                    })
                  }
                  className="w-full rounded border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 font-mono text-[#F1F5F9]"
                />
              </div>
            </div>

            <label className="flex items-center justify-between rounded border border-[#263449] bg-[#0B1220] px-3 py-2 cursor-pointer">
              <span className="text-[#F1F5F9]">Judge Guided Demo Bar Active</span>
              <input
                type="checkbox"
                checked={settings.judge_demo_mode}
                onChange={(e) => setSettings({ ...settings, judge_demo_mode: e.target.checked })}
                className="h-4 w-4 accent-[#8B7CFF]"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#39BDF8] px-4 py-1.5 text-xs font-semibold text-[#080D18] hover:bg-[#5ecbfa] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> Save Settings
          </button>
        </form>

        {/* Safety Posture */}
        <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#22C55E]" />
            <h2 className="text-base font-semibold text-[#F1F5F9]">
              Read-Only Security & Advisory Posture
            </h2>
          </div>
          <p className="text-xs text-[#94A3B8]">
            TRACEFORGE AI is strictly observational. Sensitive keys (API secrets, signatures, authorization headers) are redacted before persistence.
          </p>

          <div className="divide-y divide-[#263449] text-xs">
            {guards.map((g) => (
              <div key={g.label} className="flex items-center justify-between py-2">
                <span className="text-[#F1F5F9]">{g.label}</span>
                <span
                  className={`font-mono font-semibold ${
                    g.value === g.expected ? "text-[#22C55E]" : "text-[#F05252]"
                  }`}
                >
                  {g.value ? "ENABLED" : "BLOCKED"}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Demo Data Management */}
        <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-[#39BDF8]" />
            <h2 className="text-base font-semibold text-[#F1F5F9]">
              Synthetic Demo Dataset Controls
            </h2>
          </div>
          <p className="text-xs text-[#94A3B8]">
            Load Demo Scenarios is idempotent (preserves custom simulations and avoids duplicates). Reset clears all stored traces.
          </p>
          <div className="flex items-center justify-between rounded border border-[#263449] bg-[#0B1220] px-3.5 py-2.5 text-xs">
            <span className="text-[#94A3B8]">Currently Stored Traces</span>
            <span className="font-mono text-sm font-semibold text-[#39BDF8]">
              {health.stored_traces}
            </span>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={handleLoadDemo}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#39BDF8] px-3.5 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5ecbfa] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
              <span>Load Demo Scenarios</span>
            </button>
            <button
              onClick={() => setConfirmReset(true)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#F05252]/50 bg-[#F05252]/10 px-3.5 py-2 text-xs font-semibold text-[#F05252] hover:bg-[#F05252]/20 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Reset Demo Data</span>
            </button>
          </div>
          <div className="pt-2 border-t border-[#263449] space-y-1.5 text-xs text-[#94A3B8]">
            <div className="flex items-center justify-between">
              <span>Version {health.version} · SQLite {health.database_connected ? "CONNECTED" : "OFFLINE"}</span>
              <a
                href="http://127.0.0.1:8000/docs"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[#39BDF8] hover:underline"
              >
                Swagger /docs <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span>AI: {health.ai_status} ({health.gemini_model})</span>
              <span>WS: {health.websocket_endpoint} ({health.websocket_clients} client{health.websocket_clients === 1 ? "" : "s"})</span>
            </div>
          </div>
        </div>

        {/* Delta Integration Readiness Adapters */}
        <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-5 space-y-3 text-xs">
          <div className="flex items-center gap-2">
            <PlugZap className="h-5 w-5 text-[#8B7CFF]" />
            <h2 className="text-base font-semibold text-[#F1F5F9]">
              Simulated TradingView & AlgoHub Adapter Readiness
            </h2>
          </div>
          <p className="text-[#94A3B8]">{adapterExamples?.disclaimer}</p>
          <pre className="rounded border border-[#263449] bg-[#080D18] p-3 font-mono text-[11px] text-[#F1F5F9] overflow-x-auto max-h-44">
            {JSON.stringify(adapterExamples?.tradingview_webhook_example || {}, null, 2)}
          </pre>
          <button
            onClick={handleTestAdapterIngest}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#8B7CFF]/50 bg-[#8B7CFF]/15 px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:bg-[#8B7CFF]/25"
          >
            Test Safe Local TradingView Webhook Ingest
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Reset All Demo Telemetry?"
        description="This will permanently delete all stored traces, execution events, incidents, investigations, replay sessions, and reports from the local SQLite database. You can reload them anytime."
        confirmLabel="Reset Database"
        danger
        busy={busy}
        onConfirm={handleConfirmReset}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
};
