import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Download, FileCode2, FileText, Printer, Search } from "lucide-react";
import {
  fetchReportDetail,
  fetchReports,
  getReportExportUrl,
  loadDemoScenarios,
} from "../api/client";
import { EmptyState, ErrorState, LoadingState } from "../components/EmptyState";
import { StatusBadge } from "../components/StatusBadge";
import { useTraceContext } from "../context/TraceContext";
import type { ReportDetail, ReportSummary } from "../types";

export const ReportsPage: React.FC = () => {
  const { traceId: routeTraceId } = useParams<{ traceId?: string }>();
  const navigate = useNavigate();
  const { selectedTraceId, setSelectedTraceId, refreshChrome } = useTraceContext();

  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [selectedReport, setSelectedReport] = useState<ReportDetail | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchReports();
      setReports(list);
      const targetId = routeTraceId || selectedTraceId || list[0]?.trace_id;
      if (targetId && list.some((r) => r.trace_id === targetId)) {
        setLoadingDetail(true);
        const detail = await fetchReportDetail(targetId);
        setSelectedReport(detail);
        setSelectedTraceId(targetId);
        setLoadingDetail(false);
      } else if (list[0]) {
        setLoadingDetail(true);
        const detail = await fetchReportDetail(list[0].trace_id);
        setSelectedReport(detail);
        setSelectedTraceId(list[0].trace_id);
        setLoadingDetail(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load forensic reports");
    } finally {
      setLoading(false);
      setLoadingDetail(false);
    }
  }, [routeTraceId, selectedTraceId, setSelectedTraceId]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const handleSelect = async (tid: string) => {
    setSelectedTraceId(tid);
    navigate(`/app/reports/${encodeURIComponent(tid)}`);
    setLoadingDetail(true);
    try {
      const detail = await fetchReportDetail(tid);
      setSelectedReport(detail);
    } finally {
      setLoadingDetail(false);
    }
  };

  if (loading) return <LoadingState message="Loading forensic report archive..." />;
  if (error) return <ErrorState message={error} onRetry={loadList} />;
  if (reports.length === 0) {
    return (
      <EmptyState
        title="No Forensic Reports Generated Yet"
        description="Load demo incidents or investigate a trace to produce PDF, HTML, and JSON reports."
        actionLabel="Load Demo Scenarios"
        onAction={async () => {
          await loadDemoScenarios(false);
          await refreshChrome();
          loadList();
        }}
      />
    );
  }

  const filtered = reports.filter((r) => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return (
      r.trace_id.toLowerCase().includes(q) ||
      r.title.toLowerCase().includes(q) ||
      r.instrument.toLowerCase().includes(q) ||
      r.incident_category.toLowerCase().includes(q)
    );
  });

  const payload = selectedReport?.report_payload || {};

  return (
    <div className="space-y-6">
      <div className="border-b border-[#D9DCD2] pb-5">
        <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B85436]">
          Module 04 · Audit-Ready Exports
        </div>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#172B23]">
          Forensic Report Centre
        </h1>
        <p className="mt-1 text-sm text-[#68766D]">
          Every claim references stored event IDs and SHA-256 payload fingerprints. Export live
          PDF, JSON, or print-ready HTML dossiers.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Report History Archive */}
        <div className="lg:col-span-4 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#68766D]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search report archive..."
              className="w-full rounded-xl border border-[#D9DCD2] bg-white py-2 pl-9 pr-3 text-xs text-[#172B23] focus:border-[#243D32] focus:outline-none"
            />
          </div>

          <div className="space-y-2 max-h-[640px] overflow-y-auto pr-1">
            {filtered.map((rep) => {
              const active = selectedReport?.trace_id === rep.trace_id;
              return (
                <button
                  key={rep.report_id}
                  type="button"
                  onClick={() => handleSelect(rep.trace_id)}
                  className={`w-full rounded-xl border p-4 text-left transition-all ${
                    active
                      ? "border-[#243D32] bg-[#243D32] text-[#F4F1E8]"
                      : "border-[#D9DCD2] bg-white text-[#172B23] hover:border-[#243D32]/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-[11px] font-bold ${
                        active ? "text-[#D8F36A]" : "text-[#243D32]"
                      }`}
                    >
                      {rep.trace_id}
                    </span>
                    <StatusBadge value={rep.incident_category} />
                  </div>
                  <div className="mt-1.5 font-display text-sm font-semibold">{rep.title}</div>
                  <div
                    className={`mt-1 font-mono text-[11px] ${
                      active ? "text-[#C7D3CC]" : "text-[#68766D]"
                    }`}
                  >
                    {rep.instrument} · {rep.human_review_status}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Report Preview & Export */}
        <div className="lg:col-span-8">
          {loadingDetail || !selectedReport ? (
            <LoadingState message="Rendering forensic report dossier..." />
          ) : (
            <div className="rounded-2xl border border-[#D9DCD2] bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#D9DCD2] pb-4">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#B85436]">
                    Report ID: {selectedReport.report_id}
                  </div>
                  <h2 className="mt-1 font-display text-2xl font-bold text-[#172B23]">
                    {selectedReport.title}
                  </h2>
                  <p className="mt-1 font-mono text-xs text-[#68766D]">
                    Generated: {selectedReport.generated_at} · Mode:{" "}
                    {String(payload.investigation_mode || "Deterministic")}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <a
                    href={getReportExportUrl(selectedReport.trace_id, "pdf")}
                    download
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#243D32] px-3.5 py-2 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23]"
                  >
                    <Download className="h-3.5 w-3.5" /> Download PDF
                  </a>
                  <a
                    href={getReportExportUrl(selectedReport.trace_id, "json")}
                    download
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCD2] bg-[#F4F1E8] px-3.5 py-2 text-xs font-semibold text-[#172B23] hover:bg-[#E8DFCD]"
                  >
                    <FileCode2 className="h-3.5 w-3.5" /> Export JSON
                  </a>
                  <a
                    href={getReportExportUrl(selectedReport.trace_id, "html")}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCD2] bg-[#F4F1E8] px-3.5 py-2 text-xs font-semibold text-[#172B23] hover:bg-[#E8DFCD]"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print HTML
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-[#D9DCD2] bg-[#F4F1E8] p-4">
                  <div className="font-mono text-[10px] uppercase text-[#243D32] font-semibold">
                    Expected Execution
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#172B23]">
                    {String(payload.expected_execution || "—")}
                  </p>
                </div>
                <div className="rounded-xl border border-[#B85436]/40 bg-[#B85436]/8 p-4">
                  <div className="font-mono text-[10px] uppercase text-[#B85436] font-semibold">
                    Observed Execution
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#172B23]">
                    {String(payload.actual_execution || "—")}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[#D9DCD2] bg-white p-4">
                <div className="font-mono text-[10px] uppercase text-[#68766D]">
                  Incident Summary &amp; Root Cause
                </div>
                <p className="mt-1.5 text-sm text-[#172B23]">
                  {String(payload.incident_summary || "")}
                </p>
                <p className="mt-2 text-xs font-medium text-[#243D32]">
                  Root Cause: {String(payload.root_cause_findings?.likely_root_cause || "")}
                </p>
              </div>

              {/* Chronology Preview */}
              {Array.isArray(payload.chronological_events) && (
                <div className="overflow-x-auto rounded-xl border border-[#D9DCD2]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F4F1E8] font-mono text-[10px] uppercase text-[#68766D]">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Event</th>
                        <th className="px-3 py-2">Source</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Δ ms</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8DFCD] font-mono">
                      {payload.chronological_events.map(
                        (ev: Record<string, unknown>, i: number) => (
                          <tr key={i}>
                            <td className="px-3 py-2">{String(ev.sequence ?? i + 1)}</td>
                            <td className="px-3 py-2 font-semibold text-[#172B23]">
                              {String(ev.event_type || "")}
                            </td>
                            <td className="px-3 py-2 text-[#68766D]">{String(ev.source || "")}</td>
                            <td className="px-3 py-2">
                              <StatusBadge value={String(ev.status || "INFO")} />
                            </td>
                            <td className="px-3 py-2">{String(ev.elapsed_from_prev_ms ?? "—")}</td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="rounded-xl border border-[#D9DCD2] bg-[#E8DFCD] p-4 text-xs text-[#172B23] flex items-start gap-2">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#243D32]" />
                <div>
                  <strong>Advisory &amp; Review Status ({selectedReport.human_review_status}):</strong>{" "}
                  {String(payload.recommended_diagnostic_action || "")}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
