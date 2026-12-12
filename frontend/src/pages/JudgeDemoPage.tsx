import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  RotateCcw,
  WifiOff,
} from "lucide-react";
import { loadDemoScenarios } from "../api/client";
import { useTraceContext } from "../context/TraceContext";

interface DemoStage {
  step: number;
  title: string;
  subtitle: string;
  route: string;
  ctaLabel: string;
  talkingPoint: string;
}

const DEMO_STAGES: DemoStage[] = [
  {
    step: 1,
    title: "Product Identity & Studio Architecture",
    subtitle: "TRACEFORGE AI — Forensic Intelligence Studio",
    route: "/",
    ctaLabel: "Open Landing Page",
    talkingPoint:
      "Show the editorial landing page introducing TRACEFORGE AI as a read-only flight recorder for Trading Bot & APIs.",
  },
  {
    step: 2,
    title: "Intelligence Overview",
    subtitle: "Live SQLite Telemetry & KPIs",
    route: "/app",
    ctaLabel: "Open Overview",
    talkingPoint:
      "Point out real SQLite counts (traces, incidents, duplicates, auth failures, rate limits) and click-through cards.",
  },
  {
    step: 3,
    title: "Delta Exchange India Connection Verification",
    subtitle: "Public REST & WebSocket Health",
    route: "/app/integrations",
    ctaLabel: "Verify Integrations",
    talkingPoint:
      "Show live Delta India REST + WebSocket status, official India Testnet probe, and strict zero-key safety.",
  },
  {
    step: 4,
    title: "Live Market Ticker & Level-2 Order Book",
    subtitle: "Real Delta Exchange Market Context",
    route: "/app/markets",
    ctaLabel: "Open Live Markets",
    talkingPoint:
      "Demonstrate real BTCUSD / ETHUSD prices, candles, bid/ask depth, and offline recorded snapshot fallback.",
  },
  {
    step: 5,
    title: "TradingView Webhook Integration & Local Alert Test",
    subtitle: "Validated Ingestion Pipeline",
    route: "/app/integrations",
    ctaLabel: "Open Webhook Tester",
    talkingPoint:
      "Trigger a local TradingView alert test and show that it creates a correlated trace labeled local_test vs external_webhook.",
  },
  {
    step: 6,
    title: "Phantom Double-Execution Investigation Dossier",
    subtitle: "Flagship Incident: 2 BTC-PERP → 4 BTC-PERP",
    route: "/app/investigations/trc_delta_phantom01",
    ctaLabel: "Open Phantom Investigation",
    talkingPoint:
      "Inspect expected (2 BTC) vs observed (4 BTC), identical SHA-256 payload hashes, and interactive evidence highlighting.",
  },
  {
    step: 7,
    title: "Interactive Forensic Execution Graph",
    subtitle: "Branching Causal Reconstruction",
    route: "/app/timeline/trc_delta_phantom01",
    ctaLabel: "Open Execution Graph",
    talkingPoint:
      "Zoom into the Burnt Copper retry fork branching from the primary path and inspect the exact delayed acknowledgement node.",
  },
  {
    step: 8,
    title: "Evidence-Grounded Gemini Explanation",
    subtitle: "Separated Deterministic vs AI Findings",
    route: "/app/investigations/trc_delta_phantom01",
    ctaLabel: "Re-run Investigator",
    talkingPoint:
      "Click Re-run Investigator to execute Gemini grounded strictly in stored event evidence with deterministic fallback safety.",
  },
  {
    step: 9,
    title: "Original vs Counterfactual Replay",
    subtitle: "Idempotency Policy Verification",
    route: "/app/replay/trc_delta_phantom01",
    ctaLabel: "Launch Replay Lab",
    talkingPoint:
      "Step forward through playback to compare 4 BTC observed exposure vs 2 BTC counterfactual when idempotency deduplicates the retry.",
  },
  {
    step: 10,
    title: "Custom Execution Simulation in Scenario Lab",
    subtitle: "Live Parameterized Trace Generation",
    route: "/app/scenario-lab",
    ctaLabel: "Open Scenario Lab",
    talkingPoint:
      "Toggle Idempotency Enabled ON vs OFF on a 2-delivery webhook retry to prove the backend dynamically alters trace outcomes.",
  },
  {
    step: 11,
    title: "Recurring Pattern Intelligence",
    subtitle: "Cross-Trace Anomaly Aggregation",
    route: "/app/patterns",
    ctaLabel: "Open Pattern Intelligence",
    talkingPoint:
      "Click recurring duplicate-webhook or auth failure patterns to drill down into every affected trace.",
  },
  {
    step: 12,
    title: "Downloadable PDF & JSON Forensic Report",
    subtitle: "Audit-Ready Documentation Export",
    route: "/app/reports/trc_delta_phantom01",
    ctaLabel: "Open Report Centre",
    talkingPoint:
      "Preview the complete Phantom Double-Execution report and download the styled PDF or JSON export.",
  },
];

export const JudgeDemoPage: React.FC = () => {
  const navigate = useNavigate();
  const { setSelectedTraceId, offlineFallbackMode, setOfflineFallbackMode, refreshChrome } =
    useTraceContext();
  const [stageIdx, setStageIdx] = useState(0);
  const [busyPrep, setBusyPrep] = useState(false);

  const stage = DEMO_STAGES[stageIdx];

  const handlePrepare = async () => {
    setBusyPrep(true);
    try {
      await loadDemoScenarios(false);
      setSelectedTraceId("trc_delta_phantom01");
      await refreshChrome();
    } finally {
      setBusyPrep(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-[#D9DCD2] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B85436]">
            Techfest IIT Bombay · Guided Evaluation Sequence
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#172B23]">
            Competition Judge Demo
          </h1>
          <p className="mt-1 text-sm text-[#68766D]">
            12-step guided walkthrough using live application data, real Delta market telemetry,
            and reproducible simulated incidents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrepare}
            disabled={busyPrep}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#243D32] px-4 py-2 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {busyPrep ? "Preparing..." : "Ensure Demo Ready"}
          </button>
          <button
            type="button"
            onClick={() => setOfflineFallbackMode(!offlineFallbackMode)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium ${
              offlineFallbackMode
                ? "border-[#B85436] bg-[#B85436]/12 text-[#8F3A20]"
                : "border-[#D9DCD2] bg-white text-[#172B23]"
            }`}
          >
            <WifiOff className="h-3.5 w-3.5" />
            {offlineFallbackMode ? "Offline Snapshot Fallback: ON" : "Offline Fallback: OFF"}
          </button>
        </div>
      </div>

      {/* Active Stage Focus Card */}
      <div className="rounded-2xl border border-[#243D32]/30 bg-[#243D32] p-7 text-[#F4F1E8] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D8F36A] px-3 py-1 font-mono text-xs font-bold text-[#172B23]">
            <Award className="h-3.5 w-3.5" /> Stage {stage.step} of {DEMO_STAGES.length}
          </span>
          <span className="font-mono text-xs text-[#C7D3CC]">Route: {stage.route}</span>
        </div>

        <div>
          <h2 className="font-display text-2xl font-bold text-white">{stage.title}</h2>
          <div className="mt-1 font-mono text-xs text-[#D8F36A]">{stage.subtitle}</div>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#DCE4DF]">
            {stage.talkingPoint}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#345446] pt-5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={stageIdx === 0}
              onClick={() => setStageIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[#345446] bg-[#172B23] px-3.5 py-2 text-xs font-semibold text-[#F4F1E8] hover:border-[#D8F36A] disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Previous
            </button>
            <button
              type="button"
              disabled={stageIdx === DEMO_STAGES.length - 1}
              onClick={() => setStageIdx((i) => Math.min(DEMO_STAGES.length - 1, i + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[#345446] bg-[#172B23] px-3.5 py-2 text-xs font-semibold text-[#F4F1E8] hover:border-[#D8F36A] disabled:opacity-40"
            >
              Next <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setStageIdx(0)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#345446] px-3 py-2 text-xs text-[#C7D3CC] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Restart Demo
            </button>
          </div>

          <button
            type="button"
            onClick={() => navigate(stage.route)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#D8F36A] px-5 py-2.5 text-xs font-bold text-[#172B23] hover:bg-[#cbe854]"
          >
            {stage.ctaLabel} <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Stage Grid Checklist */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {DEMO_STAGES.map((s, idx) => {
          const active = idx === stageIdx;
          return (
            <button
              key={s.step}
              type="button"
              onClick={() => setStageIdx(idx)}
              className={`rounded-xl border p-4 text-left transition-all ${
                active
                  ? "border-[#243D32] bg-[#D8F36A]/35 ring-1 ring-[#243D32]"
                  : "border-[#D9DCD2] bg-white hover:border-[#243D32]/60"
              }`}
            >
              <div className="flex items-center justify-between font-mono text-[10px] uppercase text-[#68766D]">
                <span>Stage {s.step.toString().padStart(2, "0")}</span>
                <span className="text-[#243D32]">{s.route}</span>
              </div>
              <div className="mt-1 font-display text-sm font-bold text-[#172B23]">{s.title}</div>
              <div className="mt-0.5 text-xs text-[#68766D]">{s.subtitle}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
