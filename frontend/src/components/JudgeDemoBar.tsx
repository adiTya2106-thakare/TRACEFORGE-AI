import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, Award, RotateCcw, X } from "lucide-react";
import { loadDemoScenarios, resetDemoScenarios } from "../api/client";
import { ConfirmDialog } from "./ConfirmDialog";

export const JUDGE_STAGES = [
  {
    step: 1,
    title: "Execution Overview",
    summary: "Real-time SQLite KPIs, fault-domain & severity charts, and Featured Critical Incident.",
    route: "/",
  },
  {
    step: 2,
    title: "Phantom Double-Execution Incident",
    summary: "Inspect BUY 2 BTC-PERP intended vs 4 BTC-PERP observed across 2 simulated orders.",
    route: "/investigations/trc_delta_phantom01",
  },
  {
    step: 3,
    title: "Unified Execution Trace",
    summary: "Examine correlated events, webhook deliveries, simulated orders, and SHA-256 digests.",
    route: "/traces/trc_delta_phantom01",
  },
  {
    step: 4,
    title: "Reconstructed Timeline & Branching",
    summary: "Visualize main execution vs retry-branch-1, 2,600ms ACK delay, and deviation node.",
    route: "/timeline/trc_delta_phantom01",
  },
  {
    step: 5,
    title: "Root-Cause Investigation",
    summary: "Deterministic hypothesis, alternative explanations, and explainable evidence strength.",
    route: "/investigations/trc_delta_phantom01",
  },
  {
    step: 6,
    title: "Supporting Evidence Separation",
    summary: "Distinct OBSERVED FACT, RULE-BASED FINDING, SYNTHESIS, and COUNTERFACTUAL badges.",
    route: "/investigations/trc_delta_phantom01",
  },
  {
    step: 7,
    title: "Original Execution Replay",
    summary: "Step chronologically through recorded events when duplicate webhook was accepted.",
    route: "/replay/trc_delta_phantom01",
  },
  {
    step: 8,
    title: "Counterfactual Replay",
    summary: "Verify how a 30s idempotency guard suppresses the retry and prevents +2 BTC excess exposure.",
    route: "/replay/trc_delta_phantom01",
  },
  {
    step: 9,
    title: "Generated Forensic Report",
    summary: "Preview audit-ready report and download binary PDF or structured JSON.",
    route: "/reports/trc_delta_phantom01",
  },
  {
    step: 10,
    title: "Custom Scenario Simulation",
    summary: "Configure instrument, ACK delay, retries, and idempotency ON/OFF live in Scenario Lab.",
    route: "/replay?tab=scenario-lab",
  },
  {
    step: 11,
    title: "Recurring Pattern Intelligence",
    summary: "Cross-trace aggregation of repeated retries, 429 rate limits, auth drift, and slippage.",
    route: "/patterns",
  },
];

interface JudgeDemoBarProps {
  onClose: () => void;
}

export const JudgeDemoBar: React.FC<JudgeDemoBarProps> = ({ onClose }) => {
  const navigate = useNavigate();
  const [stageIdx, setStageIdx] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);

  const current = JUDGE_STAGES[stageIdx];

  const goTo = (idx: number) => {
    const clamped = Math.max(0, Math.min(JUDGE_STAGES.length - 1, idx));
    setStageIdx(clamped);
    navigate(JUDGE_STAGES[clamped].route);
  };

  const handleResetAndReload = async () => {
    setBusy(true);
    try {
      await resetDemoScenarios();
      await loadDemoScenarios(false);
      setConfirmReset(false);
      setStageIdx(0);
      navigate("/");
      window.dispatchEvent(new CustomEvent("traceforge:refresh"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="no-print border-b border-[#8B7CFF]/40 bg-[#172338] px-4 py-2.5">
        <div className="max-w-[1440px] mx-auto flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start sm:items-center gap-2.5">
            <span className="inline-flex items-center gap-1 rounded bg-[#8B7CFF]/20 border border-[#8B7CFF]/50 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#8B7CFF] shrink-0">
              <Award className="h-3.5 w-3.5" />
              JUDGE DEMO {current.step}/11
            </span>
            <div className="text-xs">
              <span className="font-semibold text-[#F1F5F9]">{current.title}: </span>
              <span className="text-[#94A3B8]">{current.summary}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => goTo(stageIdx - 1)}
              disabled={stageIdx === 0}
              className="inline-flex items-center gap-1 rounded border border-[#263449] bg-[#111B2D] px-2.5 py-1 text-xs text-[#F1F5F9] hover:border-[#39BDF8] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <button
              onClick={() => goTo(stageIdx + 1)}
              disabled={stageIdx === JUDGE_STAGES.length - 1}
              className="inline-flex items-center gap-1 rounded bg-[#39BDF8] px-2.5 py-1 text-xs font-semibold text-[#080D18] hover:bg-[#5ecbfa] disabled:opacity-40"
            >
              Next Stage <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1 rounded border border-[#F5B942]/40 bg-[#F5B942]/10 px-2.5 py-1 text-xs font-medium text-[#F5B942] hover:bg-[#F5B942]/20"
            >
              <RotateCcw className="h-3 w-3" /> Reset Demo
            </button>
            <button
              onClick={onClose}
              className="rounded p-1 text-[#94A3B8] hover:text-[#F1F5F9]"
              aria-label="Exit Judge Demo Mode"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Reset & Reload Demo for Next Judge?"
        description="This clears any custom simulations and restores the clean 9-trace competition dataset from stage 1."
        confirmLabel="Reset & Reload Demo"
        danger={false}
        busy={busy}
        onConfirm={handleResetAndReload}
        onCancel={() => setConfirmReset(false)}
      />
    </>
  );
};
