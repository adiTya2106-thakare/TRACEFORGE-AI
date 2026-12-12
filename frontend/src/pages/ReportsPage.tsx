import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Download, ExternalLink, FileDown, FileText, Printer } from "lucide-react";
import { fetchReportDetail, fetchReports } from "../api/client";
import type { ReportDetail, ReportSummary } from "../types";
import { EmptyState, ErrorState, LoadingState } from "../components/EmptyState";
import { EvidenceBadge } from "../components/EvidenceBadge";
import { StatusBadge } from "../components/StatusBadge";

export const ReportsPage: React.FC = () => {
  const { traceId } = useParams<{ traceId?: string }>();
  const navigate = useNavigate();

  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [selectedTraceId, setSelectedTraceId] = useState<string>(traceId || "");
  const [detail, setDetail] = useState<ReportDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const list = await fetchReports();
        setReports(list);
        const target =
          traceId ||
          list.find((r) => r.trace_id === "trc_delta_phantom01")?.trace_id ||
          list[0]?.trace_id ||
          "";
        setSelectedTraceId(target);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load forensic reports.");
        setLoading(false);
      }
    })();
  }, [traceId]);

  useEffect(() => {
    if (!selectedTraceId) {
      if (reports.length === 0) setLoading(false);
      return;
    }
    (async () => {
      setLoading(true);
      try {
        const d = await fetchReportDetail(selectedTraceId);
        setDetail(d);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load report details.");
      } finally {
        setLoading(false);
      }
    })();
  }, [selectedTraceId]);

  if (loading) return <LoadingState message="Loading Forensic Reports..." />;
  if (error) return <ErrorState message={error} />;

  if (reports.length === 0) {
    return (
      <EmptyState
        title="No Forensic Reports Generated"
        description="Load demo scenarios or run an investigation on any trace to generate evidence-backed reports."
        actionLabel="Go to Overview"
        onAction={() => navigate("/")}
      />
    );
  }

  const p = detail?.report_payload || {};
  const rc = p.root_cause_findings || {};
  const conf = p.confidence_explanation || {};
  const orderIds = p.order_identifiers || [];

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">
            Forensic Incident Reports
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Audit-ready execution evidence reports with binary PDF download, JSON export, and print-friendly HTML.
          </p>
        </div>

        {detail && (
          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/reports/${detail.trace_id}/export?format=pdf`}
              download={`${detail.trace_id}_report.pdf`}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#39BDF8] px-3 py-1.5 text-xs font-semibold text-[#080D18] hover:bg-[#5ecbfa]"
            >
              <FileDown className="h-3.5 w-3.5" /> Download PDF
            </a>
            <a
              href={`/api/reports/${detail.trace_id}/export?format=json`}
              download={`${detail.trace_id}_report.json`}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#263449] bg-[#111B2D] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#39BDF8]"
            >
              <Download className="h-3.5 w-3.5 text-[#39BDF8]" /> Download JSON
            </a>
            <a
              href={`/api/reports/${detail.trace_id}/export?format=html`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#263449] bg-[#111B2D] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#39BDF8]"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#8B7CFF]" /> Print-Friendly HTML
            </a>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#263449] bg-[#111B2D] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#39BDF8]"
            >
              <Printer className="h-3.5 w-3.5" /> Print Page
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="no-print lg:col-span-4 space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
            Generated Reports ({reports.length})
          </div>
          {reports.map((r) => {
            const active = r.trace_id === selectedTraceId;
            return (
              <button
                type="button"
                key={r.report_id}
                onClick={() => {
                  setSelectedTraceId(r.trace_id);
                  navigate(`/reports/${r.trace_id}`);
                }}
                className={`w-full text-left cursor-pointer rounded-lg border p-3.5 transition-colors ${
                  active
                    ? "border-[#39BDF8] bg-[#172338]"
                    : "border-[#263449] bg-[#111B2D] hover:border-[#39BDF8]/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge value={r.incident_category} />
                  <StatusBadge value={r.human_review_status} />
                </div>
                <div className="mt-2 text-xs font-semibold text-[#F1F5F9]">{r.title}</div>
                <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-[#94A3B8]">
                  <span className="text-[#39BDF8]">{r.trace_id}</span>
                  <span>{r.instrument}</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-8">
          {detail && (
            <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-6 space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-[#263449] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#39BDF8]">
                    <FileText className="h-4 w-4" />
                    <span>{detail.report_id}</span>
                    <span>·</span>
                    <span>{detail.trace_id}</span>
                    <span>·</span>
                    <span className="text-[#94A3B8]">{p.investigation_mode || "DETERMINISTIC_RULES_ONLY"}</span>
                  </div>
                  <h2 className="mt-1 text-lg font-semibold text-[#F1F5F9]">{detail.title}</h2>
                  <div className="mt-1 text-[11px] font-mono text-[#94A3B8]">
                    Generated: {new Date(detail.generated_at).toISOString()}
                  </div>
                </div>
                <StatusBadge value={detail.human_review_status} size="md" />
              </div>

              <div className="grid grid-cols-2 gap-3 md:grid-cols-4 text-xs">
                <div className="rounded border border-[#263449] bg-[#0B1220] p-2.5">
                  <div className="text-[10px] uppercase text-[#94A3B8]">Category / Severity</div>
                  <div className="mt-1 font-mono text-[#F1F5F9]">
                    {detail.incident_category} ({p.severity || "—"})
                  </div>
                </div>
                <div className="rounded border border-[#263449] bg-[#0B1220] p-2.5">
                  <div className="text-[10px] uppercase text-[#94A3B8]">Instrument</div>
                  <div className="mt-1 font-mono text-[#F1F5F9]">{detail.instrument}</div>
                </div>
                <div className="rounded border border-[#263449] bg-[#0B1220] p-2.5">
                  <div className="text-[10px] uppercase text-[#94A3B8]">Bot ID</div>
                  <div className="mt-1 font-mono text-[#F1F5F9]">{detail.bot_id}</div>
                </div>
                <div className="rounded border border-[#263449] bg-[#0B1220] p-2.5">
                  <div className="text-[10px] uppercase text-[#94A3B8]">Evidence Strength</div>
                  <div className="mt-1 font-mono text-[#39BDF8]">
                    {conf.evidence_strength || conf.label || "MODERATE"}
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Incident Summary
                </h3>
                <p className="mt-1.5 text-sm text-[#F1F5F9]">{p.incident_summary}</p>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
                <div className="rounded border border-[#22C55E]/30 bg-[#22C55E]/5 p-3">
                  <div className="font-semibold uppercase text-[#22C55E]">Expected Execution</div>
                  <p className="mt-1 text-[#F1F5F9]">{p.expected_execution}</p>
                </div>
                <div className="rounded border border-[#F05252]/30 bg-[#F05252]/5 p-3">
                  <div className="font-semibold uppercase text-[#F05252]">Actual Execution</div>
                  <p className="mt-1 text-[#F1F5F9]">{p.actual_execution}</p>
                </div>
              </div>

              {orderIds.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8] mb-2">
                    Order Identifiers ({orderIds.length})
                  </h3>
                  <div className="overflow-x-auto rounded border border-[#263449]">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-[#0B1220] text-[#94A3B8] uppercase">
                        <tr>
                          <th className="px-2.5 py-2">Order ID</th>
                          <th className="px-2.5 py-2">Side</th>
                          <th className="px-2.5 py-2">Requested</th>
                          <th className="px-2.5 py-2">Filled</th>
                          <th className="px-2.5 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#263449]">
                        {orderIds.map((o: any) => (
                          <tr key={o.order_id}>
                            <td className="px-2.5 py-2 font-mono text-[#39BDF8]">{o.order_id}</td>
                            <td className="px-2.5 py-2 font-mono">{o.side}</td>
                            <td className="px-2.5 py-2 font-mono">{o.requested_qty}</td>
                            <td className="px-2.5 py-2 font-mono">{o.filled_qty}</td>
                            <td className="px-2.5 py-2"><StatusBadge value={o.status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="rounded border border-[#263449] bg-[#0B1220] p-4 space-y-2 text-xs">
                <div className="font-semibold uppercase text-[#39BDF8]">Root-Cause Findings</div>
                <p><strong className="text-[#94A3B8]">Deviation Point:</strong> {rc.deviation_point}</p>
                <p><strong className="text-[#94A3B8]">Likely Root Cause:</strong> {rc.likely_root_cause}</p>
                <p><strong className="text-[#94A3B8]">Evidence Strength Justification:</strong> {conf.justification}</p>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8] mb-2">
                  Chronological Event Table ({(p.chronological_event_table || []).length})
                </h3>
                <div className="overflow-x-auto rounded border border-[#263449]">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-[#0B1220] text-[#94A3B8] uppercase">
                      <tr>
                        <th className="px-2.5 py-2">#</th>
                        <th className="px-2.5 py-2">Event</th>
                        <th className="px-2.5 py-2">Status</th>
                        <th className="px-2.5 py-2">Delta</th>
                        <th className="px-2.5 py-2">Order ID</th>
                        <th className="px-2.5 py-2">SHA-256 Hash</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#263449]">
                      {(p.chronological_event_table || []).map((row: any) => (
                        <tr key={row.event_id} className={row.is_deviation_point ? "bg-[#F05252]/10" : ""}>
                          <td className="px-2.5 py-2 font-mono">{row.step}</td>
                          <td className="px-2.5 py-2 font-medium text-[#F1F5F9]">{row.event_type}</td>
                          <td className="px-2.5 py-2"><StatusBadge value={row.status} /></td>
                          <td className="px-2.5 py-2 font-mono text-[#94A3B8]">{row.elapsed_from_prev_ms}ms</td>
                          <td className="px-2.5 py-2 font-mono text-[#39BDF8]">{row.order_id || "—"}</td>
                          <td className="px-2.5 py-2 font-mono text-[#94A3B8]">{String(row.payload_hash).slice(0, 14)}…</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8] mb-2">
                  Supporting Evidence ({(p.supporting_evidence || []).length})
                </h3>
                <div className="space-y-2">
                  {(p.supporting_evidence || []).map((item: any, i: number) => (
                    <div key={i} className="rounded border border-[#263449] bg-[#0B1220] p-2.5 text-xs">
                      <EvidenceBadge label={item.label} />
                      <span className="ml-2 font-semibold text-[#F1F5F9]">{item.title}</span>
                      <p className="mt-1 text-[#94A3B8]">{item.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded border border-[#F5B942]/30 bg-[#F5B942]/5 p-3.5 text-xs">
                <div className="font-semibold uppercase text-[#F5B942]">
                  Recommended Diagnostic Action (Human Review: {detail.human_review_status})
                </div>
                <p className="mt-1 text-[#F1F5F9]">{p.recommended_diagnostic_action}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
