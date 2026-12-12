import React, { useEffect, useState } from "react";
import { Database, ExternalLink, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { fetchHealth, loadDemoScenarios, resetDemoScenarios } from "../api/client";
import type { HealthResponse } from "../types";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ErrorState, LoadingState } from "../components/EmptyState";

export const SettingsPage: React.FC = () => {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const h = await fetchHealth();
      setHealth(h);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load system settings.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleLoadDemo = async () => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await loadDemoScenarios(true);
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

  if (loading) return <LoadingState message="Loading system configuration & safety policy..." />;
  if (error || !health) return <ErrorState message={error || "Health endpoint unreachable."} onRetry={load} />;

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
          Settings & Safety Guardrails
        </h1>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Verify read-only diagnostic boundaries, manage synthetic demo datasets, and inspect API status.
        </p>
      </div>

      {banner && (
        <div className="rounded-lg border border-[#39BDF8]/40 bg-[#39BDF8]/10 px-4 py-3 text-xs text-[#F1F5F9]">
          {banner}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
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
              <div key={g.label} className="flex items-center justify-between py-2.5">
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

        {/* Demo Data Management & Diagnostics */}
        <div className="space-y-5">
          <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Database className="h-5 w-5 text-[#39BDF8]" />
              <h2 className="text-base font-semibold text-[#F1F5F9]">
                Synthetic Demo Dataset Controls
              </h2>
            </div>
            <p className="text-xs text-[#94A3B8]">
              Load all 6 signature scenarios (plus recurring pattern traces) into SQLite or reset the database to verify empty states.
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
                <span>Load / Reload Demo Data</span>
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
          </div>

          <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-5 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-[#F1F5F9]">Backend Engine Diagnostics</h3>
            <div className="flex justify-between text-[#94A3B8]">
              <span>Version</span>
              <span className="font-mono text-[#F1F5F9]">{health.version}</span>
            </div>
            <div className="flex justify-between text-[#94A3B8]">
              <span>SQLite Connection</span>
              <span className="font-mono text-[#22C55E]">
                {health.database_connected ? "CONNECTED" : "DISCONNECTED"}
              </span>
            </div>
            <a
              href="http://127.0.0.1:8000/docs"
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 text-[#39BDF8] hover:underline"
            >
              <span>Open Interactive FastAPI Swagger Docs (/docs)</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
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
