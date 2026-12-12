import React, { useCallback, useEffect, useState } from "react";
import { Cpu, Database, KeyRound, RefreshCw, Save, ShieldCheck, Trash2 } from "lucide-react";
import {
  fetchHealth,
  fetchSettings,
  getAdminToken,
  resetDemoScenarios,
  setAdminToken,
  updateSettings,
} from "../api/client";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ErrorState, LoadingState } from "../components/EmptyState";
import { StatusBadge } from "../components/StatusBadge";
import { useTraceContext } from "../context/TraceContext";
import type { AppSettings, HealthResponse } from "../types";

export const SettingsPage: React.FC = () => {
  const { refreshChrome } = useTraceContext();
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [adminTokenInput, setAdminTokenInput] = useState(() => getAdminToken());

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, h] = await Promise.all([fetchSettings(), fetchHealth()]);
      setSettings(s);
      setHealth(h);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load system settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setNotice(null);
    try {
      const updated = await updateSettings({
        investigation_mode: settings.investigation_mode,
        idempotency_window_sec: settings.idempotency_window_sec,
        latency_warning_threshold_ms: settings.latency_warning_threshold_ms,
        slippage_warning_bps: settings.slippage_warning_bps,
        judge_demo_mode: settings.judge_demo_mode,
      });
      setSettings(updated);
      setNotice("Diagnostic settings persisted to SQLite.");
      await refreshChrome();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    await resetDemoScenarios();
    setConfirmReset(false);
    setNotice("Database cleared.");
    await refreshChrome();
    await loadData();
  };

  if (loading) return <LoadingState message="Loading system configuration..." />;
  if (error || !settings) {
    return <ErrorState message={error || "Settings unavailable"} onRetry={loadData} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-[#D9DCD2] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B85436]">
            Studio Governance &amp; Safety
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#172B23]">
            System Configuration
          </h1>
          <p className="mt-1 text-sm text-[#68766D]">
            Inspect backend connectivity, Gemini AI grounding mode, diagnostic thresholds, and
            read-only safety guarantees.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCD2] bg-white px-3.5 py-2 text-xs font-medium text-[#172B23] hover:bg-[#E8DFCD]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh Health
        </button>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#243D32]/30 bg-[#D8F36A]/45 px-4 py-2.5 text-xs font-medium text-[#172B23]">
          {notice}
        </div>
      )}

      {/* System Status Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-[#D9DCD2] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#243D32]">
              <Database className="h-4 w-4" /> Persistence ({(health?.database_dialect || "sqlite").toUpperCase()})
            </span>
            <StatusBadge value={health?.database_connected ? "HEALTHY" : "OFFLINE"} />
          </div>
          <p className="mt-2 font-mono text-xs text-[#68766D]">
            {health?.stored_traces ?? 0} persisted traces ·{" "}
            {health?.public_demo_mode ? "Public Judge Demo Lock" : "Local Studio Mode"}
          </p>
        </div>

        <div className="rounded-2xl border border-[#D9DCD2] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#243D32]">
              <Cpu className="h-4 w-4" /> Gemini AI Engine
            </span>
            <StatusBadge
              value={settings.gemini_configured ? "ACTIVE" : "WARNING"}
            />
          </div>
          <p className="mt-2 font-mono text-xs text-[#68766D]">
            Model: {settings.gemini_model} · Key configured via backend .env (hidden)
          </p>
        </div>

        <div className="rounded-2xl border border-[#243D32]/25 bg-[#243D32] p-5 text-[#F4F1E8]">
          <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#D8F36A]">
            <ShieldCheck className="h-4 w-4" /> Read-Only Safety Lock
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#DCE4DF]">
            Live orders: Disabled · Config auto-writes: Disabled · Private keys: Never stored in DB
            or frontend.
          </p>
        </div>
      </div>

      {/* Diagnostic Settings Form */}
      <div className="rounded-2xl border border-[#D9DCD2] bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#243D32]">
              <KeyRound className="h-3.5 w-3.5" /> Operator Admin Token (Session-Only)
            </div>
            <p className="mt-0.5 text-xs text-[#68766D]">
              Required only when deployed in Public Judge Demo Mode to unlock database resets or
              settings writes. Never persisted to disk or Git.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="password"
              value={adminTokenInput}
              onChange={(e) => setAdminTokenInput(e.target.value)}
              placeholder="Optional X-Admin-Token"
              className="rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-1.5 font-mono text-xs text-[#172B23]"
            />
            <button
              type="button"
              onClick={() => {
                setAdminToken(adminTokenInput);
                setNotice(
                  adminTokenInput.trim()
                    ? "Session Admin Token applied."
                    : "Session Admin Token cleared."
                );
              }}
              className="rounded-lg border border-[#243D32] bg-[#243D32] px-3 py-1.5 text-xs font-semibold text-[#D8F36A]"
            >
              Apply
            </button>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-[#D9DCD2] bg-white p-6 space-y-5"
      >
        <h2 className="font-display text-lg font-bold text-[#172B23]">
          Forensic Investigation Thresholds
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="block text-xs">
            <span className="font-mono uppercase text-[#68766D]">Investigation Engine Mode</span>
            <select
              value={settings.investigation_mode}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  investigation_mode: e.target.value as AppSettings["investigation_mode"],
                })
              }
              className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 text-xs font-medium text-[#172B23]"
            >
              <option value="GEMINI_EVIDENCE_GROUNDED">
                GEMINI EVIDENCE GROUNDED (with deterministic fallback)
              </option>
              <option value="DETERMINISTIC_FALLBACK">DETERMINISTIC FALLBACK</option>
              <option value="DETERMINISTIC_RULES_ONLY">DETERMINISTIC RULES ONLY</option>
            </select>
          </label>

          <label className="block text-xs">
            <span className="font-mono uppercase text-[#68766D]">
              Advisory Idempotency Window (seconds)
            </span>
            <input
              type="number"
              min={1}
              max={300}
              value={settings.idempotency_window_sec}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  idempotency_window_sec: Number(e.target.value),
                })
              }
              className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 font-mono text-xs"
            />
          </label>

          <label className="block text-xs">
            <span className="font-mono uppercase text-[#68766D]">
              Latency Warning Threshold (ms)
            </span>
            <input
              type="number"
              min={100}
              max={60000}
              step={100}
              value={settings.latency_warning_threshold_ms}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  latency_warning_threshold_ms: Number(e.target.value),
                })
              }
              className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 font-mono text-xs"
            />
          </label>

          <label className="block text-xs">
            <span className="font-mono uppercase text-[#68766D]">
              Slippage Warning Threshold (bps)
            </span>
            <input
              type="number"
              min={1}
              max={500}
              value={settings.slippage_warning_bps}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  slippage_warning_bps: Number(e.target.value),
                })
              }
              className="mt-1 w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 font-mono text-xs"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8DFCD] pt-4">
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#B85436]/45 bg-white px-4 py-2 text-xs font-semibold text-[#B85436] hover:bg-[#B85436]/10"
          >
            <Trash2 className="h-3.5 w-3.5" /> Reset Demo Database
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#243D32] px-5 py-2.5 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving..." : "Save Configuration"}
          </button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmReset}
        title="Reset Demo Database?"
        description="This removes all stored execution traces, events, investigations, and reports from SQLite."
        confirmLabel="Confirm Reset"
        onConfirm={handleReset}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
};
