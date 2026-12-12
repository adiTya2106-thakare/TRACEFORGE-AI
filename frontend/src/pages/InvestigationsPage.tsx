import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlertOctagon,
  CheckCircle2,
  FileText,
  GitCommitHorizontal,
  HelpCircle,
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
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const detailRef = useRef<HTMLDivElement | null>(null);

  const [categoryFilter, setCategoryFilter] = useState(searchParams.get("category") || "ALL");
  const [severityFilter, setSeverityFilter] = useState(searchParams.get("severity") || "ALL");

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(traceId || null);
  const [activeIncident, setActiveIncident] = useState<Incident | null>(null);
  const [activeInv, setActiveInv] = useState<Investigation | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const loadList = async (preserveSelection = false) => {
    if (!preserveSelection) setLoading(true);
    setError(null);
    try {
      const list = await fetchIncidents({
        category: categoryFilter !== "ALL" ? categoryFilter : undefined,
        severity: severityFilter !== "ALL" ? severityFilter : undefined,
      });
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
      } else {
        setActiveIncident(null);
        setActiveInv(null);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load forensic investigations.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadList();
  }, [categoryFilter, severityFilter]);

  useEffect(() => {
    if (!traceId || incidents.length === 0) return;
    const match = incidents.find((i) => i.trace_id === traceId) || null;
    setSelectedTraceId(traceId);
    setActiveIncident(match);
    if (match?.investigation) {
      setActiveInv(match.investigation);
    } else {
      setLoadingDetail(true);
      fetchTraceDetail(traceId)
        .then((d) => setActiveInv(d.latest_investigation))
        .finally(() => setLoadingDetail(false));
    }
  }, [traceId]);

  const handleSelectIncident = async (inc: Incident) => {
    // Immediate UI update without blocking spinner flash
    setSelectedTraceId(inc.trace_id);
    setActiveIncident(inc);
    if (inc.investigation) {
      setActiveInv(inc.investigation);
    } else {
      setLoadingDetail(true);
      try {
        const d = await fetchTraceDetail(inc.trace_id);
        setActiveInv(d.latest_investigation);
      } finally {
        setLoadingDetail(false);
      }
    }
    navigate(`/investigations/${inc.trace_id}${searchParams.toString() ? `?${searchParams.toString()}` : ""}`, {
      replace: true,
    });
    // Smooth scroll to detail console on smaller viewports
    if (window.innerWidth < 1024 && detailRef.current) {
      detailRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleRerun = async () => {
    if (!selectedTraceId) return;
    setBusyAction(true);
    try {
      const updated = await runInvestigation(selectedTraceId);
      setActiveInv(updated);
      await loadList(true);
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
      await loadList(true);
      window.dispatchEvent(new CustomEvent("traceforge:refresh"));
    } finally {
      setBusyAction(false);
    }
  };

  if (loading) return <LoadingState message="Loading Forensic Investigation Console..." />;
  if (error) return <ErrorState message={error} onRetry={() => loadList()} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">
            Incident Investigation Console
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Evidence-grounded root-cause forensics with explainable evidence strength, alternative hypotheses, and missing-telemetry checks.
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

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#263449] bg-[#111B2D] p-3 text-xs">
        <span className="text-[#94A3B8] font-medium">Filter Incidents:</span>
        <select
          aria-label="Filter by fault domain"
          value={categoryFilter}
          onChange={(e) => {
            const val = e.target.value;
            setCategoryFilter(val);
            const next = new URLSearchParams(searchParams);
            if (val === "ALL") next.delete("category");
            else next.set("category", val);
            setSearchParams(next);
          }}
          className="rounded border border-[#263449] bg-[#0B1220] px-2.5 py-1 text-[#F1F5F9]"
        >
          <option value="ALL">All Fault Domains</option>
          <option value="DUPLICATE_EXECUTION">DUPLICATE_EXECUTION</option>
          <option value="AUTH">AUTH</option>
          <option value="EXCHANGE">EXCHANGE</option>
          <option value="NETWORK">NETWORK</option>
          <option value="LIQUIDITY">LIQUIDITY</option>
          <option value="SLIPPAGE">SLIPPAGE</option>
          <option value="UNKNOWN">UNKNOWN</option>
        </select>

        <select
          aria-label="Filter by severity"
          value={severityFilter}
          onChange={(e) => {
            const val = e.target.value;
            setSeverityFilter(val);
            const next = new URLSearchParams(searchParams);
            if (val === "ALL") next.delete("severity");
            else next.set("severity", val);
            setSearchParams(next);
          }}
          className="rounded border border-[#263449] bg-[#0B1220] px-2.5 py-1 text-[#F1F5F9]"
        >
          <option value="ALL">All Severities</option>
          <option value="CRITICAL">CRITICAL</option>
          <option value="HIGH">HIGH</option>
          <option value="MEDIUM">MEDIUM</option>
          <option value="LOW">LOW</option>
        </select>
      </div>

      {incidents.length === 0 && !activeInv ? (
        <EmptyState
          title="No Matching Incidents"
          description="No anomalous executions match your filters. Clear filters or load demo scenarios from the Overview page."
          actionLabel="Clear Filters"
          onAction={() => {
            setCategoryFilter("ALL");
            setSeverityFilter("ALL");
            setSearchParams({});
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left incident queue */}
          <div className="lg:col-span-4 space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              Detected Incidents ({incidents.length})
            </div>
            {incidents.map((inc) => {
              const active = inc.trace_id === selectedTraceId;
              return (
                <button
                  type="button"
                  key={inc.incident_id}
                  onClick={() => handleSelectIncident(inc)}
                  data-testid={`incident-card-${inc.trace_id}`}
                  className={`w-full text-left cursor-pointer rounded-lg border p-3.5 transition-colors ${
                    active
                      ? "border-[#39BDF8] bg-[#172338] ring-1 ring-[#39BDF8]/40"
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
                </button>
              );
            })}
          </div>

          {/* Right forensic console */}
          <div ref={detailRef} className="lg:col-span-8 space-y-4">
            {loadingDetail ? (
              <LoadingState message="Loading investigation details..." />
            ) : activeInv ? (
              <>
                <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {activeIncident && <StatusBadge value={activeIncident.severity} size="md" />}
                      <StatusBadge value={activeInv.fault_domain} size="md" />
                      <StatusBadge value={activeInv.human_review_status} size="md" />
                      <span className="rounded border border-[#263449] bg-[#0B1220] px-2 py-0.5 font-mono text-[10px] text-[#94A3B8]">
                        {activeInv.investigation_mode}
                      </span>
                    </div>
                    <button
                      onClick={() => navigate(`/traces/${activeInv.trace_id}`)}
                      className="font-mono text-xs text-[#39BDF8] hover:underline"
                    >
                      {activeInv.trace_id} →
                    </button>
                  </div>

                  <h2 className="mt-3 text-lg font-semibold text-[#F1F5F9]">
                    {activeIncident?.title || `Forensic Investigation — ${activeInv.trace_id}`}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#94A3B8]">
                    {activeInv.what_happened}
                  </p>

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

                  <div className="mt-4 space-y-3 rounded-md border border-[#263449] bg-[#0B1220] p-4 text-sm">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-[#F5B942]">
                        Deviation Point
                      </div>
                      <p className="mt-1 text-[#F1F5F9]">{activeInv.deviation_point}</p>
                    </div>
                    <div className="border-t border-[#263449] pt-3">
                      <div className="text-xs font-semibold uppercase tracking-wider text-[#39BDF8]">
                        Root-Cause Hypothesis ({activeInv.investigation_mode})
                      </div>
                      <p className="mt-1 text-[#F1F5F9]">{activeInv.likely_root_cause}</p>
                    </div>
                    {activeInv.supporting_event_ids.length > 0 && (
                      <div className="border-t border-[#263449] pt-3">
                        <div className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8] mb-1.5">
                          Supporting Event IDs
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {activeInv.supporting_event_ids.map((eid) => (
                            <button
                              key={eid}
                              onClick={() => navigate(`/timeline/${activeInv.trace_id}`)}
                              className="rounded border border-[#263449] bg-[#111B2D] px-2 py-0.5 font-mono text-[11px] text-[#39BDF8] hover:border-[#39BDF8]"
                            >
                              {eid}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Deterministic / Constrained Synthesis Panel */}
                <div className="rounded-lg border border-[#8B7CFF]/40 bg-[#111B2D] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#8B7CFF]">
                      <Sparkles className="h-4 w-4" />
                      <span>
                        {activeInv.investigation_mode === "GEMINI_EVIDENCE_GROUNDED"
                          ? "Google Gemini Evidence-Grounded Analysis"
                          : "Deterministic Rule Diagnostic Synthesis"}
                      </span>
                    </div>
                    <EvidenceBadge
                      label={
                        activeInv.investigation_mode === "GEMINI_EVIDENCE_GROUNDED"
                          ? "AI-GENERATED EXPLANATION"
                          : "RULE-BASED FINDING"
                      }
                    />
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[#F1F5F9]">
                    {activeInv.ai_explanation}
                  </p>
                </div>

                {/* Evidence Panel */}
                <div id="evidence" className="rounded-lg border border-[#263449] bg-[#111B2D] p-5">
                  <h3 className="text-sm font-semibold text-[#F1F5F9]">
                    Supporting Forensic Evidence ({activeInv.evidence_items.length})
                  </h3>
                  <p className="text-xs text-[#94A3B8]">
                    Every conclusion separates observed telemetry facts, deterministic rules, and simulated counterfactuals.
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

                {/* Alternative Explanations & Missing Evidence */}
                {(activeInv.alternative_explanations.length > 0 || activeInv.missing_evidence.length > 0) && (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-4 text-xs">
                      <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[#94A3B8]">
                        <HelpCircle className="h-4 w-4 text-[#39BDF8]" />
                        <span>Alternative Explanations Considered</span>
                      </div>
                      <ul className="mt-2 list-disc pl-4 space-y-1.5 text-[#94A3B8]">
                        {activeInv.alternative_explanations.length > 0 ? (
                          activeInv.alternative_explanations.map((alt, i) => <li key={i}>{alt}</li>)
                        ) : (
                          <li>No competing explanations triggered by observed events.</li>
                        )}
                      </ul>
                    </div>

                    <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-4 text-xs">
                      <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[#F5B942]">
                        <AlertOctagon className="h-4 w-4" />
                        <span>Missing Evidence / Telemetry Gaps</span>
                      </div>
                      <ul className="mt-2 list-disc pl-4 space-y-1.5 text-[#94A3B8]">
                        {activeInv.missing_evidence.length > 0 ? (
                          activeInv.missing_evidence.map((m, i) => <li key={i} className="text-[#F5B942]">{m}</li>)
                        ) : (
                          <li className="text-[#22C55E]">All expected lifecycle stages are present for this trace.</li>
                        )}
                      </ul>
                    </div>
                  </div>
                )}

                {/* Explainable Evidence Strength & Advisory Action */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-4">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                      Explainable Evidence Strength
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <span className="font-mono text-base font-semibold text-[#39BDF8]">
                        {activeInv.evidence_strength.replace(/_/g, " ")}
                      </span>
                      <StatusBadge value={activeInv.confidence_label} />
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
                      {activeInv.confidence_justification}
                    </p>
                    {activeInv.evidence_strength_criteria.length > 0 && (
                      <ul className="mt-2 space-y-1 text-[11px] text-[#F1F5F9]">
                        {activeInv.evidence_strength_criteria.map((c, i) => (
                          <li key={i} className="flex items-center gap-1.5">
                            <CheckCircle2 className="h-3 w-3 text-[#22C55E] shrink-0" />
                            <span>{c}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-4">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#F5B942]">
                      <ShieldAlert className="h-4 w-4" />
                      <span>Recommended Corrective Actions (Advisory)</span>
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
      )}
    </div>
  );
};
