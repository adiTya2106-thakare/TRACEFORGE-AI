import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertOctagon,
  CheckCircle2,
  FileText,
  GitCommitHorizontal,
  PlaySquare,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  fetchIncidents,
  fetchTraceDetail,
  runInvestigation,
  updateReviewStatus,
} from "../api/client";
import type { Incident, Investigation } from "../types";
import { EmptyState, ErrorState, LoadingState } from "../components/EmptyState";
import { EvidenceBadge } from "../components/EvidenceBadge";
import { StatusBadge } from "../components/StatusBadge";

export const InvestigationsPage: React.FC = () => {
  const { traceId } = useParams<{ traceId?: string }>();
  const navigate = useNavigate();

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(traceId || null);
  const [activeIncident, setActiveIncident] = useState<Incident | null>(null);
  const [activeInv, setActiveInv] = useState<Investigation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const loadList = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchIncidents();
      setIncidents(list);
      const targetId = traceId || selectedTraceId || (list[0]?.trace_id ?? null);
      if (targetId) {
        setSelectedTraceId(targetId);
        const match = list.find((i) => i.trace_id === targetId) || null;
        setActiveIncident(match);
        if (match?.investigation) {
          setActiveInv(match.investigation);
        } else {
          const detail = await fetchTraceDetail(targetId);
          setActiveInv(detail.latest_investigation);
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load forensic investigations.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadList();
  }, [traceId]);

  const selectTrace = async (tid: string) => {
    setSelectedTraceId(tid);
    navigate(`/investigations/${tid}`);
  };

  const handleRerun = async () => {
    if (!selectedTraceId) return;
    setBusyAction(true);
    try {
      const updated = await runInvestigation(selectedTraceId);
      setActiveInv(updated);
      await loadList();
    } finally {
      setBusyAction(false);
    }
  };

  const handleReview = async (status: "APPROVED" | "DISMISSED" | "PENDING_REVIEW") => {
    if (!activeInv) return;
    setBusyAction(true);
    try {
      const updated = await updateReviewStatus(activeInv.investigation_id, status);
      setActiveInv(updated);
      await loadList();
      window.dispatchEvent(new CustomEvent("traceforge:refresh"));
    } finally {
      setBusyAction(false);
    }
  };

  if (loading) return <LoadingState message="Loading Forensic Investigation Console..." />;
  if (error) return <ErrorState message={error} onRetry={loadList} />;

  if (incidents.length === 0 && !activeInv) {
    return (
      <EmptyState
        title="No Incidents Recorded"
        description="No anomalous executions are currently stored. Load the demo scenarios on the Overview page to inspect Phantom Double-Execution and other fault domains."
        actionLabel="Go to Overview"
        onAction={() => navigate("/")}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">
            Incident Investigation Console
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Evidence-grounded root-cause forensics separating observed facts, rule findings, AI synthesis, and counterfactuals.
          </p>
        </div>
        {selectedTraceId && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleRerun}
              disabled={busyAction}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#263449] bg-[#111B2D] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#39BDF8]/50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#39BDF8] ${busyAction ? "animate-spin" : ""}`} />
              <span>Re-run Investigator</span>
            </button>
            <button
              onClick={() => navigate(`/timeline/${selectedTraceId}`)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#263449] bg-[#111B2D] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#39BDF8]/50"
            >
              <GitCommitHorizontal className="h-3.5 w-3.5 text-[#39BDF8]" />
              <span>Timeline</span>
            </button>
            <button
              onClick={() => navigate(`/replay/${selectedTraceId}`)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#263449] bg-[#111B2D] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#8B7CFF]/50"
            >
              <PlaySquare className="h-3.5 w-3.5 text-[#8B7CFF]" />
              <span>Replay</span>
            </button>
            <button
              onClick={() => navigate(`/reports/${selectedTraceId}`)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#39BDF8] px-3 py-1.5 text-xs font-semibold text-[#080D18]"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Report</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left incident queue */}
        <div className="lg:col-span-4 space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
            Detected Incidents ({incidents.length})
          </div>
          {incidents.map((inc) => {
            const active = inc.trace_id === selectedTraceId;
            return (
              <div
                key={inc.incident_id}
                onClick={() => selectTrace(inc.trace_id)}
                className={`cursor-pointer rounded-lg border p-3.5 transition-colors ${
                  active
                    ? "border-[#39BDF8] bg-[#172338]"
                    : "border-[#263449] bg-[#111B2D] hover:border-[#39BDF8]/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge value={inc.severity} />
                  <StatusBadge value={inc.category} />
                </div>
                <div className="mt-2 text-sm font-semibold text-[#F1F5F9]">{inc.title}</div>
                <div className="mt-1 flex items-center justify-between text-xs font-mono text-[#94A3B8]">
                  <span className="text-[#39BDF8]">{inc.trace_id}</span>
                  <span>{inc.instrument}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right forensic console */}
        <div className="lg:col-span-8 space-y-4">
          {activeInv ? (
            <>
              {/* Header & Status */}
              <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {activeIncident && <StatusBadge value={activeIncident.severity} size="md" />}
                    <StatusBadge value={activeInv.fault_domain} size="md" />
                    <StatusBadge value={activeInv.human_review_status} size="md" />
                  </div>
                  <span className="font-mono text-xs text-[#39BDF8]">{activeInv.trace_id}</span>
                </div>

                <h2 className="mt-3 text-lg font-semibold text-[#F1F5F9]">
                  {activeIncident?.title || `Forensic Investigation — ${activeInv.trace_id}`}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#94A3B8]">
                  {activeInv.what_happened}
                </p>

                {/* Expected vs Actual */}
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-md border border-[#22C55E]/30 bg-[#22C55E]/5 p-3.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#22C55E]">
                      Expected Execution
                    </div>
                    <p className="mt-1 text-sm text-[#F1F5F9]">{activeInv.expected_behavior}</p>
                  </div>
                  <div
                    className={`rounded-md border p-3.5 ${
                      activeInv.fault_domain === "NO_INCIDENT"
                        ? "border-[#22C55E]/30 bg-[#22C55E]/5"
                        : "border-[#F05252]/40 bg-[#F05252]/5"
                    }`}
                  >
                    <div
                      className={`text-[11px] font-semibold uppercase tracking-wider ${
                        activeInv.fault_domain === "NO_INCIDENT" ? "text-[#22C55E]" : "text-[#F05252]"
                      }`}
                    >
                      Actually Observed
                    </div>
                    <p className="mt-1 text-sm text-[#F1F5F9]">{activeInv.actual_behavior}</p>
                  </div>
                </div>

                {/* Deviation + Root Cause */}
                <div className="mt-4 space-y-3 rounded-md border border-[#263449] bg-[#0B1220] p-4 text-sm">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#F5B942]">
                      Deviation Point
                    </div>
                    <p className="mt-1 text-[#F1F5F9]">{activeInv.deviation_point}</p>
                  </div>
                  <div className="border-t border-[#263449] pt-3">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#39BDF8]">
                      Likely Root Cause (Deterministic Rule Conclusion)
                    </div>
                    <p className="mt-1 text-[#F1F5F9]">{activeInv.likely_root_cause}</p>
                  </div>
                </div>
              </div>

              {/* Grounded AI Explanation */}
              <div className="rounded-lg border border-[#8B7CFF]/40 bg-[#111B2D] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#8B7CFF]">
                    <Sparkles className="h-4 w-4" />
                    <span>Evidence-Grounded AI-Assisted Explanation</span>
                  </div>
                  <EvidenceBadge label="AI-GENERATED EXPLANATION" />
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[#F1F5F9]">
                  {activeInv.ai_explanation}
                </p>
              </div>

              {/* Distinct Evidence Panel */}
              <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-5">
                <h3 className="text-sm font-semibold text-[#F1F5F9]">
                  Supporting Forensic Evidence ({activeInv.evidence_items.length})
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  Every conclusion is strictly separated into observed telemetry facts, deterministic rules, and simulated counterfactuals.
                </p>

                <div className="mt-3 space-y-2.5">
                  {activeInv.evidence_items.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-md border border-[#263449] bg-[#172338]/60 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <EvidenceBadge label={item.label} />
                          <span className="font-semibold text-[#F1F5F9]">{item.title}</span>
                        </div>
                        {item.event_id && (
                          <span className="font-mono text-[11px] text-[#39BDF8]">
                            {item.event_id}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-[#94A3B8] leading-relaxed">{item.detail}</p>
                      {(item.timestamp || item.payload_hash) && (
                        <div className="mt-2 flex flex-wrap gap-4 font-mono text-[10px] text-[#94A3B8]">
                          {item.timestamp && <span>TS: {item.timestamp}</span>}
                          {item.payload_hash && <span>SHA-256: {item.payload_hash.slice(0, 20)}...</span>}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Confidence, Advisory Action & Human Review */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                    Confidence Assessment
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-semibold font-mono text-[#39BDF8]">
                      {Math.round(activeInv.confidence_score * 100)}%
                    </span>
                    <StatusBadge value={activeInv.confidence_label} />
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
                    {activeInv.confidence_justification}
                  </p>
                </div>

                <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#F5B942]">
                    <ShieldAlert className="h-4 w-4" />
                    <span>Recommended Diagnostic Action (Advisory)</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#F1F5F9]">
                    {activeInv.recommended_action}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#263449] pt-3">
                    <button
                      onClick={() => handleReview("APPROVED")}
                      disabled={busyAction}
                      className="inline-flex items-center gap-1 rounded border border-[#22C55E]/40 bg-[#22C55E]/15 px-2.5 py-1 text-xs font-medium text-[#22C55E] hover:bg-[#22C55E]/25"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve Finding
                    </button>
                    <button
                      onClick={() => handleReview("DISMISSED")}
                      disabled={busyAction}
                      className="inline-flex items-center gap-1 rounded border border-[#263449] bg-[#172338] px-2.5 py-1 text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9]"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Dismiss
                    </button>
                  </div>
                </div>
              </div>

              {/* Data Limitations */}
              <div className="rounded-lg border border-[#263449] bg-[#0B1220] p-4 text-xs text-[#94A3B8]">
                <div className="flex items-center gap-1.5 font-semibold text-[#F1F5F9]">
                  <AlertOctagon className="h-3.5 w-3.5 text-[#F5B942]" />
                  <span>Data Limitations & Read-Only Safety Boundary</span>
                </div>
                <ul className="mt-1.5 list-disc pl-5 space-y-1">
                  {activeInv.data_limitations.map((lim, i) => (
                    <li key={i}>{lim}</li>
                  ))}
                </ul>
              </div>
            </>
          ) : (
            <EmptyState
              title="Select an Incident to Inspect"
              description="Choose any detected incident from the left queue to view its forensic root-cause analysis."
            />
          )}
        </div>
      </div>
    </div>
  );
};
