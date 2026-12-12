import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, RefreshCw, Search, ShieldAlert } from "lucide-react";
import { fetchIncidents, loadDemoScenarios } from "../api/client";
import { EmptyState, ErrorState, LoadingState } from "../components/EmptyState";
import { StatusBadge } from "../components/StatusBadge";
import { useTraceContext } from "../context/TraceContext";
import type { Incident } from "../types";

export const InvestigationsListPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setSelectedTraceId, refreshChrome } = useTraceContext();

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [categoryFilter, setCategoryFilter] = useState(searchParams.get("category") || "ALL");
  const [severityFilter, setSeverityFilter] = useState("ALL");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cat = searchParams.get("category");
    if (cat) setCategoryFilter(cat);
  }, [searchParams]);

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchIncidents({
        category: categoryFilter !== "ALL" ? categoryFilter : undefined,
        severity: severityFilter !== "ALL" ? severityFilter : undefined,
      });
      setIncidents(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load incidents");
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, severityFilter]);

  useEffect(() => {
    loadIncidents();
    const handler = () => loadIncidents();
    window.addEventListener("traceforge:refresh", handler);
    return () => window.removeEventListener("traceforge:refresh", handler);
  }, [loadIncidents]);

  const filtered = incidents.filter((inc) => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return (
      inc.title.toLowerCase().includes(q) ||
      inc.trace_id.toLowerCase().includes(q) ||
      inc.bot_id.toLowerCase().includes(q) ||
      inc.instrument.toLowerCase().includes(q)
    );
  });

  const handleOpen = (traceId: string) => {
    setSelectedTraceId(traceId);
    navigate(`/app/investigations/${encodeURIComponent(traceId)}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-[#D9DCD2] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B85436]">
            Module 03 · AI Forensic Investigation Centre
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#172B23]">
            Incident Investigation Centre
          </h1>
          <p className="mt-1 text-sm text-[#68766D]">
            Select any flagged execution incident to open its full evidence-grounded root-cause
            dossier.
          </p>
        </div>

        <button
          type="button"
          onClick={loadIncidents}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCD2] bg-white px-3.5 py-2 text-xs font-medium text-[#172B23] hover:bg-[#E8DFCD]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh Incidents
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#D9DCD2] bg-white p-4 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#68766D]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by title, trace ID, instrument..."
            className="w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 py-2 pl-9 pr-3 text-xs text-[#172B23] focus:border-[#243D32] focus:outline-none"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by fault domain"
          className="rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 text-xs text-[#172B23] focus:border-[#243D32] focus:outline-none"
        >
          <option value="ALL">All Fault Domains</option>
          <option value="DUPLICATE_EXECUTION">DUPLICATE EXECUTION</option>
          <option value="AUTH">AUTH</option>
          <option value="EXCHANGE">EXCHANGE</option>
          <option value="NETWORK">NETWORK</option>
          <option value="LIQUIDITY">LIQUIDITY</option>
        </select>

        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          aria-label="Filter by severity"
          className="rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 text-xs text-[#172B23] focus:border-[#243D32] focus:outline-none"
        >
          <option value="ALL">All Severities</option>
          <option value="CRITICAL">CRITICAL</option>
          <option value="HIGH">HIGH</option>
          <option value="MEDIUM">MEDIUM</option>
          <option value="LOW">LOW</option>
        </select>
      </div>

      {loading ? (
        <LoadingState message="Loading forensic incidents..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadIncidents} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No Incidents Found"
          description="No incidents match the active filters, or demo data has not been loaded yet."
          actionLabel="Load Demo Scenarios"
          onAction={async () => {
            await loadDemoScenarios(false);
            await refreshChrome();
            loadIncidents();
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((inc) => (
            <button
              key={inc.incident_id}
              type="button"
              onClick={() => handleOpen(inc.trace_id)}
              className={`group rounded-2xl border p-5 text-left transition-all hover:border-[#243D32] hover:shadow-md ${
                inc.is_featured
                  ? "border-[#B85436]/45 bg-white"
                  : "border-[#D9DCD2] bg-white"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {inc.is_featured && (
                    <span className="rounded bg-[#B85436] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                      Flagship
                    </span>
                  )}
                  <StatusBadge value={inc.severity} />
                  <StatusBadge value={inc.category} />
                </div>
                <ShieldAlert className="h-4 w-4 text-[#B85436]" />
              </div>

              <h2 className="mt-3 font-display text-lg font-bold text-[#172B23] group-hover:text-[#243D32]">
                {inc.title}
              </h2>
              <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#68766D]">
                {inc.summary}
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8DFCD] pt-3">
                <span className="font-mono text-xs text-[#243D32]">
                  {inc.trace_id} · {inc.instrument}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#243D32]">
                  Open Dossier <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
