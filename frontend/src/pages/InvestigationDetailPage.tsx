import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  GitCommitHorizontal,
  PlaySquare,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  fetchIncidentDetail,
  fetchTraceDetail,
  runInvestigation,
  updateReviewStatus,
} from "../api/client";
import { ErrorState, LoadingState } from "../components/EmptyState";
import { EvidenceBadge } from "../components/EvidenceBadge";
import { StatusBadge } from "../components/StatusBadge";
import { useTraceContext } from "../context/TraceContext";
import type { EvidenceItem, ExecutionEvent, Incident, TraceDetail } from "../types";

export const InvestigationDetailPage: React.FC = () => {
  const { traceId } = useParams<{ traceId: string }>();
  const navigate = useNavigate();
  const { setSelectedTraceId, refreshChrome } = useTraceContext();

  const [incident, setIncident] = useState<Incident | null>(null);
  const [traceDetail, setTraceDetail] = useState<TraceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceItem | null>(null);
  const [showRawEvidence, setShowRawEvidence] = useState(false);
  const [busyRerun, setBusyRerun] = useState(false);
  const [busyReview, setBusyReview] = useState(false);

  const loadInvestigation = useCallback(async () => {
    if (!traceId) return;
    setSelectedTraceId(traceId);
    setLoading(true);
    setError(null);
    try {
      const trc = await fetchTraceDetail(traceId);
      setTraceDetail(trc);
      let inc: Incident | null = trc.incidents?.[0] || null;
      if (inc?.incident_id) {
        inc = await fetchIncidentDetail(inc.incident_id).catch(() => inc);
      }
      setIncident(inc);
      const evItems = (inc?.investigation || trc.latest_investigation)?.evidence_items || [];
      setSelectedEvidence(evItems[0] || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load investigation");
    } finally {
      setLoading(false);
    }
  }, [traceId, setSelectedTraceId]);

  useEffect(() => {
    loadInvestigation();
  }, [loadInvestigation]);

  const handleRerun = async () => {
    if (!traceId) return;
    setBusyRerun(true);
    try {
      await runInvestigation(traceId);
      await loadInvestigation();
      await refreshChrome();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to re-run investigator");
    } finally {
      setBusyRerun(false);
    }
  };

  const handleReview = async (status: "APPROVED" | "DISMISSED") => {
    const inv = incident?.investigation || traceDetail?.latest_investigation;
    if (!inv) return;
    setBusyReview(true);
    try {
      await updateReviewStatus(inv.investigation_id, status);
      await loadInvestigation();
      await refreshChrome();
    } finally {
      setBusyReview(false);
    }
  };

  if (loading) return <LoadingState message="Analyzing execution telemetry..." />;
  if (error || !traceDetail) {
    return <ErrorState message={error || "Investigation not found"} onRetry={loadInvestigation} />;
  }

  const inv = incident?.investigation || traceDetail.latest_investigation;
  const matchedEvent: ExecutionEvent | undefined = selectedEvidence?.event_id
    ? traceDetail.events.find((e) => e.event_id === selectedEvidence.event_id)
    : undefined;

  return (
    <div className="space-y-6">
      {/* Header & Actions */}
      <div className="flex flex-col gap-4 border-b border-[#D9DCD2] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <Link
            to="/app/investigations"
            className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[#243D32] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All Investigations
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            {incident && <StatusBadge value={incident.severity} size="md" />}
            {inv && <StatusBadge value={inv.fault_domain} size="md" />}
            {inv && <StatusBadge value={inv.human_review_status} size="md" />}
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold text-[#172B23] sm:text-3xl">
            {incident?.title || `Trace Forensic Dossier · ${traceDetail.trace_id}`}
          </h1>
          <p className="mt-1 font-mono text-xs text-[#68766D]">
            Trace: {traceDetail.trace_id} · Instrument: {traceDetail.instrument} · Bot:{" "}
            {traceDetail.bot_id}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRerun}
            disabled={busyRerun}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#243D32] px-4 py-2 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busyRerun ? "animate-spin" : ""}`} />
            {busyRerun ? "Running Investigator..." : "Re-run Investigator"}
          </button>
          <button
            type="button"
            onClick={() => navigate(`/app/timeline/${traceDetail.trace_id}`)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCD2] bg-white px-3.5 py-2 text-xs font-semibold text-[#172B23] hover:bg-[#E8DFCD]"
          >
            <GitCommitHorizontal className="h-3.5 w-3.5" /> View Timeline
          </button>
          <button
            type="button"
            onClick={() => navigate(`/app/replay/${traceDetail.trace_id}`)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCD2] bg-white px-3.5 py-2 text-xs font-semibold text-[#172B23] hover:bg-[#E8DFCD]"
          >
            <PlaySquare className="h-3.5 w-3.5" /> Open Replay
          </button>
          <button
            type="button"
            onClick={() => navigate(`/app/reports/${traceDetail.trace_id}`)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCD2] bg-white px-3.5 py-2 text-xs font-semibold text-[#172B23] hover:bg-[#E8DFCD]"
          >
            <FileText className="h-3.5 w-3.5" /> Generate Report
          </button>
        </div>
      </div>

      {!inv ? (
        <div className="rounded-2xl border border-[#D9DCD2] bg-white p-8 text-center">
          <p className="text-sm text-[#68766D]">
            No persisted investigation exists for this trace yet. Click &ldquo;Re-run Investigator&rdquo;
            to analyze stored telemetry.
          </p>
        </div>
      ) : (
        <>
          {/* Expected vs Observed Comparison */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#243D32]/25 bg-white p-5">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#243D32]">
                Expected Execution
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#172B23]">
                {inv.expected_behavior}
              </p>
            </div>
            <div className="rounded-2xl border border-[#B85436]/40 bg-[#B85436]/8 p-5">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#B85436]">
                Observed Execution
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#172B23]">{inv.actual_behavior}</p>
            </div>
          </div>

          {/* Diagnosis + Evidence-Strength Mode */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-5">
              <div className="rounded-2xl border border-[#D9DCD2] bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <EvidenceBadge label="RULE-BASED FINDING" />
                  <span className="font-mono text-xs text-[#68766D]">
                    Mode: {inv.investigation_mode}
                  </span>
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-[#172B23]">
                    Likely Root Cause
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#172B23]">
                    {inv.likely_root_cause}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E8DFCD] bg-[#F4F1E8] p-4">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#B85436]">
                    First Deviation Point
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#172B23]">
                    {inv.deviation_point}
                  </p>
                </div>
              </div>

              {/* AI-Generated Explanation (Strictly Separated) */}
              <div className="rounded-2xl border border-[#243D32]/30 bg-[#243D32] p-6 text-[#F4F1E8] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <EvidenceBadge
                    label={
                      inv.investigation_mode.includes("GEMINI")
                        ? "AI-GENERATED EXPLANATION"
                        : "RULE-BASED FINDING"
                    }
                  />
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#D8F36A]">
                    <Sparkles className="h-3.5 w-3.5" />
                    {inv.investigation_mode}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-[#DCE4DF]">{inv.ai_explanation}</p>
              </div>
            </div>

            {/* Right Column: Evidence Strength, Recommendations & Review */}
            <div className="lg:col-span-5 space-y-5">
              <div className="rounded-2xl border border-[#D9DCD2] bg-white p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#68766D]">
                    Evidence Strength
                  </span>
                  <StatusBadge value={inv.evidence_strength} />
                </div>
                <div className="font-display text-2xl font-bold text-[#172B23]">
                  {inv.confidence_label} (
                  {Math.round(
                    inv.confidence_score <= 1 ? inv.confidence_score * 100 : inv.confidence_score
                  )}
                  %)
                </div>
                <p className="text-xs leading-relaxed text-[#68766D]">
                  {inv.confidence_justification}
                </p>
                {inv.evidence_strength_criteria?.length > 0 && (
                  <ul className="space-y-1 border-t border-[#E8DFCD] pt-3 text-xs text-[#172B23]">
                    {inv.evidence_strength_criteria.map((c, idx) => (
                      <li key={idx}>• {c}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-2xl border border-[#D9DCD2] bg-[#E8DFCD] p-6 space-y-3">
                <div className="flex items-center gap-2 font-mono text-xs font-semibold uppercase text-[#243D32]">
                  <ShieldCheck className="h-4 w-4" />
                  Advisory Recommendation
                </div>
                <p className="text-xs leading-relaxed text-[#172B23]">{inv.recommended_action}</p>
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    disabled={busyReview}
                    onClick={() => handleReview("APPROVED")}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#243D32] px-3 py-1.5 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve Advisory
                  </button>
                  <button
                    type="button"
                    disabled={busyReview}
                    onClick={() => handleReview("DISMISSED")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D9DCD2] bg-white px-3 py-1.5 text-xs font-medium text-[#68766D] hover:text-[#172B23]"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Dismiss
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Evidence Panel + Event Inspector */}
          <div className="rounded-2xl border border-[#D9DCD2] bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D9DCD2] pb-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#172B23]">
                  Interactive Forensic Evidence ({inv.evidence_items.length})
                </h2>
                <p className="text-xs text-[#68766D]">
                  Click any evidence reference below to highlight and inspect its linked stored
                  execution event.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRawEvidence((v) => !v)}
                className="rounded-lg border border-[#D9DCD2] bg-[#F4F1E8] px-3 py-1.5 font-mono text-xs font-medium text-[#172B23] hover:bg-[#E8DFCD]"
              >
                {showRawEvidence ? "Hide Raw Evidence JSON" : "Inspect Raw Evidence"}
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-6 space-y-2.5">
                {inv.evidence_items.map((item, idx) => {
                  const isSelected = selectedEvidence === item;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedEvidence(item)}
                      className={`w-full rounded-xl border p-4 text-left transition-all ${
                        isSelected
                          ? "border-[#243D32] bg-[#D8F36A]/28 ring-1 ring-[#243D32]"
                          : "border-[#D9DCD2] bg-[#F4F1E8]/55 hover:border-[#243D32]/60"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <EvidenceBadge label={item.label} />
                        {item.event_id && (
                          <span className="font-mono text-[11px] font-semibold text-[#243D32]">
                            {item.event_id}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 font-display text-sm font-semibold text-[#172B23]">
                        {item.title}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#68766D]">{item.detail}</p>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-6">
                {matchedEvent ? (
                  <div className="sticky top-20 rounded-xl border border-[#243D32] bg-[#243D32] p-5 text-[#F4F1E8] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold uppercase text-[#D8F36A]">
                        Linked Stored Event · #{matchedEvent.sequence_index}
                      </span>
                      <StatusBadge value={matchedEvent.status} />
                    </div>
                    <div className="font-mono text-sm font-semibold">
                      {matchedEvent.event_type} ({matchedEvent.event_id})
                    </div>
                    <div className="space-y-1 text-xs text-[#DCE4DF]">
                      <div>Source: {matchedEvent.source}</div>
                      <div>Timestamp: {matchedEvent.event_timestamp}</div>
                      <div className="truncate font-mono text-[11px]">
                        SHA-256: {matchedEvent.payload_hash}
                      </div>
                      {matchedEvent.order_id && <div>Order ID: {matchedEvent.order_id}</div>}
                    </div>
                    <pre className="max-h-72 overflow-auto rounded-lg bg-[#172B23] p-3 font-mono text-[11px] text-[#DCE4DF]">
                      {JSON.stringify(matchedEvent.sanitized_payload, null, 2)}
                    </pre>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#D9DCD2] bg-[#F4F1E8] p-5 text-xs text-[#68766D]">
                    {selectedEvidence
                      ? "This evidence reference summarizes aggregate trace conditions rather than a single event ID."
                      : "Select an evidence item on the left to inspect its linked stored event."}
                  </div>
                )}
              </div>
            </div>

            {showRawEvidence && (
              <pre className="mt-5 max-h-80 overflow-auto rounded-xl bg-[#172B23] p-4 font-mono text-[11px] text-[#F4F1E8]">
                {JSON.stringify(
                  {
                    trace_id: traceDetail.trace_id,
                    simulated_orders: traceDetail.simulated_orders,
                    webhook_deliveries: traceDetail.webhook_deliveries,
                    supporting_event_ids: inv.supporting_event_ids,
                  },
                  null,
                  2
                )}
              </pre>
            )}
          </div>

          {/* Alternative Explanations, Missing Evidence & Limitations */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="rounded-2xl border border-[#D9DCD2] bg-white p-5">
              <h3 className="font-display text-sm font-bold text-[#172B23]">
                Alternative Explanations
              </h3>
              <ul className="mt-2.5 space-y-2 text-xs text-[#68766D]">
                {inv.alternative_explanations.map((alt, i) => (
                  <li key={i}>• {alt}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-[#D9DCD2] bg-white p-5">
              <h3 className="font-display text-sm font-bold text-[#172B23]">Missing Evidence</h3>
              <ul className="mt-2.5 space-y-2 text-xs text-[#68766D]">
                {inv.missing_evidence.map((m, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C27D1A]" />
                    <span>{m}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-[#D9DCD2] bg-white p-5">
              <h3 className="font-display text-sm font-bold text-[#172B23]">
                Data Scope &amp; Limitations
              </h3>
              <ul className="mt-2.5 space-y-2 text-xs text-[#68766D]">
                {inv.data_limitations.map((lim, i) => (
                  <li key={i}>• {lim}</li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
