import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowUpDown, ChevronLeft, ChevronRight, RefreshCw, Search } from "lucide-react";
import { fetchTraces, loadDemoScenarios } from "../api/client";
import { EmptyState, ErrorState, LoadingState } from "../components/EmptyState";
import { StatusBadge } from "../components/StatusBadge";
import { useTraceContext } from "../context/TraceContext";
import type { PaginatedTraces } from "../types";

export const TracesPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setSelectedTraceId, refreshChrome } = useTraceContext();

  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [instrument, setInstrument] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [resultFilter, setResultFilter] = useState("ALL");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest" | "events_desc">("newest");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PaginatedTraces | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = searchParams.get("q");
    if (q !== null) setQuery(q);
  }, [searchParams]);

  const loadTraces = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchTraces({
        search: query.trim() || undefined,
        instrument: instrument !== "ALL" ? instrument : undefined,
        status: status !== "ALL" ? status : undefined,
        execution_result: resultFilter !== "ALL" ? resultFilter : undefined,
        page,
        page_size: 12,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch traces");
    } finally {
      setLoading(false);
    }
  }, [query, instrument, status, resultFilter, page]);

  useEffect(() => {
    loadTraces();
    const handler = () => loadTraces();
    window.addEventListener("traceforge:refresh", handler);
    return () => window.removeEventListener("traceforge:refresh", handler);
  }, [loadTraces]);

  const handleLoadDemo = async () => {
    await loadDemoScenarios(false);
    await refreshChrome();
    loadTraces();
  };

  const sortedItems = [...(data?.items || [])].sort((a, b) => {
    if (sortOrder === "oldest") {
      return a.started_at.localeCompare(b.started_at);
    }
    if (sortOrder === "events_desc") {
      return b.event_count - a.event_count;
    }
    return b.started_at.localeCompare(a.started_at);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-[#D9DCD2] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B85436]">
            Module 01 · Unified Execution Registry
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#172B23]">
            Execution Trace Explorer
          </h1>
          <p className="mt-1 text-sm text-[#68766D]">
            Search, filter, and sort deterministic execution traces stored in SQLite. Click any
            trace to inspect correlated events and simulated orders.
          </p>
        </div>
        <button
          type="button"
          onClick={loadTraces}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCD2] bg-white px-3.5 py-2 text-xs font-medium text-[#172B23] hover:bg-[#E8DFCD]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Registry
        </button>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#D9DCD2] bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#68766D]" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search trace ID, bot ID, strategy..."
            className="w-full rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 py-2 pl-9 pr-3 text-xs text-[#172B23] focus:border-[#243D32] focus:outline-none"
          />
        </div>

        <select
          value={instrument}
          onChange={(e) => {
            setInstrument(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by instrument"
          className="rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 text-xs text-[#172B23] focus:border-[#243D32] focus:outline-none"
        >
          <option value="ALL">All Instruments</option>
          <option value="BTC-PERP">BTC-PERP</option>
          <option value="ETH-PERP">ETH-PERP</option>
          <option value="SOL-PERP">SOL-PERP</option>
          <option value="BTC-OPT-SIM">BTC-OPT-SIM</option>
        </select>

        <select
          value={resultFilter}
          onChange={(e) => {
            setResultFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by outcome"
          className="rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 text-xs text-[#172B23] focus:border-[#243D32] focus:outline-none"
        >
          <option value="ALL">All Outcomes</option>
          <option value="DOUBLE_EXECUTED">DOUBLE EXECUTED</option>
          <option value="REJECTED_AUTH">REJECTED AUTH</option>
          <option value="REJECTED_RATE_LIMIT">REJECTED RATE LIMIT</option>
          <option value="DELAYED_ACK">DELAYED ACK</option>
          <option value="PARTIAL_FILL">PARTIAL FILL</option>
          <option value="SLIPPAGE_ANOMALY">SLIPPAGE ANOMALY</option>
          <option value="SUCCESS">SUCCESS</option>
        </select>

        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by trace status"
          className="rounded-lg border border-[#D9DCD2] bg-[#F4F1E8]/60 px-3 py-2 text-xs text-[#172B23] focus:border-[#243D32] focus:outline-none"
        >
          <option value="ALL">All Statuses</option>
          <option value="OPEN_INCIDENT">Open Incident</option>
          <option value="INVESTIGATED">Investigated</option>
          <option value="HEALTHY">Healthy</option>
        </select>

        <button
          type="button"
          onClick={() =>
            setSortOrder((prev) =>
              prev === "newest" ? "oldest" : prev === "oldest" ? "events_desc" : "newest"
            )
          }
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D9DCD2] bg-[#F4F1E8] px-3 py-2 font-mono text-xs font-medium text-[#172B23] hover:bg-[#E8DFCD]"
        >
          <ArrowUpDown className="h-3.5 w-3.5" />
          {sortOrder === "newest"
            ? "Sort: Newest"
            : sortOrder === "oldest"
              ? "Sort: Oldest"
              : "Sort: Events ↓"}
        </button>
      </div>

      {loading ? (
        <LoadingState message="Querying execution traces..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadTraces} />
      ) : !data || sortedItems.length === 0 ? (
        <EmptyState
          title="No Matching Execution Traces"
          description="Try clearing search filters or load the pre-built Delta AlgoHub demo traces."
          actionLabel="Load Demo Scenarios"
          onAction={handleLoadDemo}
        />
      ) : (
        <div className="rounded-2xl border border-[#D9DCD2] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F4F1E8] font-mono text-[11px] uppercase tracking-wider text-[#68766D]">
                <tr>
                  <th className="px-5 py-3">Trace ID</th>
                  <th className="px-5 py-3">Instrument</th>
                  <th className="px-5 py-3">Bot ID</th>
                  <th className="px-5 py-3">Intended vs Observed</th>
                  <th className="px-5 py-3">Orders</th>
                  <th className="px-5 py-3">Events</th>
                  <th className="px-5 py-3">Outcome</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DFCD]">
                {sortedItems.map((trace) => (
                  <tr
                    key={trace.trace_id}
                    onClick={() => {
                      setSelectedTraceId(trace.trace_id);
                      navigate(`/app/traces/${encodeURIComponent(trace.trace_id)}`);
                    }}
                    className="cursor-pointer transition-colors hover:bg-[#F4F1E8]/75"
                  >
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#243D32]">
                      {trace.trace_id}
                      <div className="mt-0.5 text-[11px] font-sans font-normal text-[#68766D]">
                        {trace.strategy_name}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#172B23]">
                      {trace.instrument}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#68766D]">
                      {trace.bot_id}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs">
                      <span className="text-[#243D32]">{trace.expected_qty}</span>
                      <span className="mx-1 text-[#68766D]">/</span>
                      <span
                        className={
                          trace.observed_qty !== trace.expected_qty
                            ? "font-bold text-[#B85436]"
                            : "text-[#172B23]"
                        }
                      >
                        {trace.observed_qty}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#172B23]">
                      {trace.observed_order_count}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#68766D]">
                      {trace.event_count}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge value={trace.execution_result} />
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge value={trace.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-[#D9DCD2] bg-[#F4F1E8]/50 px-5 py-3 text-xs text-[#68766D]">
            <span>
              Page {data.page} of {data.total_pages} · {data.total} total traces
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D9DCD2] bg-white px-2.5 py-1 text-xs text-[#172B23] hover:bg-[#E8DFCD] disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={page >= data.total_pages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D9DCD2] bg-white px-2.5 py-1 text-xs text-[#172B23] hover:bg-[#E8DFCD] disabled:opacity-40"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
