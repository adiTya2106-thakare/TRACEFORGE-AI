import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowUpDown, ChevronLeft, ChevronRight, Plus, Search, X } from "lucide-react";
import { fetchTraces, ingestSimulatedEvent } from "../api/client";
import type { PaginatedTraces } from "../types";
import { EmptyState, ErrorState, LoadingState } from "../components/EmptyState";
import { StatusBadge } from "../components/StatusBadge";

export const TracesPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [status, setStatus] = useState("ALL");
  const [executionResult, setExecutionResult] = useState(
    searchParams.get("execution_result") || "ALL"
  );
  const [instrument, setInstrument] = useState("ALL");
  const [botId, setBotId] = useState("ALL");
  const [sortBy, setSortBy] = useState("started_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const [data, setData] = useState<PaginatedTraces | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [ingestOpen, setIngestOpen] = useState(false);
  const [ingestBot, setIngestBot] = useState("bot_delta_btc_01");
  const [ingestInst, setIngestInst] = useState("BTC-PERP");
  const [ingestType, setIngestType] = useState("WEBHOOK_RECEIVED");
  const [ingestSide, setIngestSide] = useState("BUY");
  const [ingestQty, setIngestQty] = useState("2");
  const [ingestStatus, setIngestStatus] = useState("SUCCESS");
  const [ingestSigId, setIngestSigId] = useState("sig_tv_sim_custom");
  const [ingesting, setIngesting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchTraces({
        search: search || undefined,
        status,
        execution_result: executionResult,
        instrument,
        bot_id: botId,
        sort_by: sortBy,
        sort_dir: sortDir,
        page,
        page_size: 10,
      });
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load execution traces.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const handler = () => load();
    window.addEventListener("traceforge:refresh", handler);
    return () => window.removeEventListener("traceforge:refresh", handler);
  }, [status, executionResult, instrument, botId, sortBy, sortDir, page]);

  const toggleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir("desc");
    }
  };

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    setIngesting(true);
    try {
      const qtyNum = parseFloat(ingestQty) || 1;
      const res = await ingestSimulatedEvent({
        event_type: ingestType,
        bot_id: ingestBot,
        instrument: ingestInst,
        expected_side: ingestSide,
        expected_qty: qtyNum,
        source: ingestType.includes("WEBHOOK") ? "WebhookGateway" : "AlgoBot",
        status: ingestStatus,
        correlation_info: { signal_id: ingestSigId },
        payload: {
          signal_id: ingestSigId,
          side: ingestSide,
          qty: qtyNum,
          instrument: ingestInst,
        },
        evidence_summary: `Simulated UI ingestion: ${ingestType} (${ingestSide} ${qtyNum} ${ingestInst})`,
      });
      setIngestOpen(false);
      window.dispatchEvent(new CustomEvent("traceforge:refresh"));
      navigate(`/traces/${res.trace_id}`);
    } finally {
      setIngesting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">
            Execution Traces
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Unified `trc_delta_*` execution records correlating signals, webhooks, auth, rate limits, and fills.
          </p>
        </div>
        <button
          onClick={() => setIngestOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#39BDF8] px-3.5 py-1.5 text-sm font-semibold text-[#080D18] hover:bg-[#5ecbfa]"
        >
          <Plus className="h-4 w-4" />
          <span>Ingest Simulated Event</span>
        </button>
      </div>

      {/* Filters Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#263449] bg-[#111B2D] p-3.5 md:grid-cols-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            load();
          }}
          className="relative md:col-span-2"
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter trace ID, instrument, bot..."
            className="w-full rounded-md border border-[#263449] bg-[#0B1220] py-1.5 pl-9 pr-3 text-sm text-[#F1F5F9] focus:border-[#39BDF8] focus:outline-none"
          />
        </form>

        <select
          value={executionResult}
          onChange={(e) => {
            setExecutionResult(e.target.value);
            setPage(1);
          }}
          className="rounded-md border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 text-sm text-[#F1F5F9]"
        >
          <option value="ALL">All Outcomes</option>
          <option value="DOUBLE_EXECUTED">DOUBLE_EXECUTED</option>
          <option value="REJECTED_AUTH">REJECTED_AUTH</option>
          <option value="REJECTED_RATE_LIMIT">REJECTED_RATE_LIMIT</option>
          <option value="DELAYED_ACK">DELAYED_ACK</option>
          <option value="PARTIAL_FILL">PARTIAL_FILL</option>
          <option value="UNEXPECTED_SLIPPAGE">UNEXPECTED_SLIPPAGE</option>
          <option value="SUCCESS">SUCCESS</option>
        </select>

        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-md border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 text-sm text-[#F1F5F9]"
        >
          <option value="ALL">All Statuses</option>
          <option value="OPEN_INCIDENT">OPEN_INCIDENT</option>
          <option value="HEALTHY">HEALTHY</option>
          <option value="ACTIVE">ACTIVE</option>
        </select>

        <select
          value={instrument}
          onChange={(e) => {
            setInstrument(e.target.value);
            setPage(1);
          }}
          className="rounded-md border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 text-sm text-[#F1F5F9]"
        >
          <option value="ALL">All Instruments</option>
          <option value="BTC-PERP">BTC-PERP</option>
          <option value="ETH-PERP">ETH-PERP</option>
          <option value="SOL-PERP">SOL-PERP</option>
        </select>

        <select
          value={botId}
          onChange={(e) => {
            setBotId(e.target.value);
            setPage(1);
          }}
          className="rounded-md border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 text-sm text-[#F1F5F9]"
        >
          <option value="ALL">All Bots</option>
          <option value="bot_delta_btc_01">bot_delta_btc_01</option>
          <option value="bot_delta_eth_02">bot_delta_eth_02</option>
          <option value="bot_delta_sol_03">bot_delta_sol_03</option>
          <option value="bot_delta_opt_04">bot_delta_opt_04</option>
        </select>
      </div>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          title="No Matching Execution Traces"
          description="Try clearing your filters or load the demo scenarios from the Overview page."
          actionLabel="Clear Filters"
          onAction={() => {
            setSearch("");
            setStatus("ALL");
            setExecutionResult("ALL");
            setInstrument("ALL");
            setBotId("ALL");
            setPage(1);
          }}
        />
      ) : (
        <div className="rounded-lg border border-[#263449] bg-[#111B2D] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#263449] bg-[#0B1220] text-[#94A3B8] uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">
                    <button onClick={() => toggleSort("trace_id")} className="inline-flex items-center gap-1 hover:text-[#F1F5F9]">
                      Trace ID <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button onClick={() => toggleSort("instrument")} className="inline-flex items-center gap-1 hover:text-[#F1F5F9]">
                      Instrument <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Bot ID</th>
                  <th className="px-4 py-3">Expected vs Observed</th>
                  <th className="px-4 py-3">Events</th>
                  <th className="px-4 py-3">
                    <button onClick={() => toggleSort("execution_result")} className="inline-flex items-center gap-1 hover:text-[#F1F5F9]">
                      Result <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">
                    <button onClick={() => toggleSort("started_at")} className="inline-flex items-center gap-1 hover:text-[#F1F5F9]">
                      Started (UTC) <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#263449]">
                {data.items.map((t) => (
                  <tr
                    key={t.trace_id}
                    onClick={() => navigate(`/traces/${t.trace_id}`)}
                    className="cursor-pointer hover:bg-[#172338]/70 transition-colors"
                  >
                    <td className="px-4 py-3 font-mono font-medium text-[#39BDF8]">{t.trace_id}</td>
                    <td className="px-4 py-3 font-medium text-[#F1F5F9]">{t.instrument}</td>
                    <td className="px-4 py-3 font-mono text-[#94A3B8]">{t.bot_id}</td>
                    <td className="px-4 py-3 font-mono">
                      <span className="text-[#94A3B8]">{t.expected_side} {t.expected_qty}</span>
                      <span className="mx-1.5 text-[#94A3B8]">→</span>
                      <span className={t.observed_qty !== t.expected_qty ? "text-[#F05252] font-semibold" : "text-[#22C55E]"}>
                        {t.observed_qty} ({t.observed_order_count} ord)
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[#F1F5F9]">{t.event_count}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={t.execution_result} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={t.status} />
                    </td>
                    <td className="px-4 py-3 font-mono text-[#94A3B8]">
                      {new Date(t.started_at).toISOString().replace("T", " ").slice(0, 19)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-[#263449] bg-[#0B1220] px-4 py-2.5 text-xs text-[#94A3B8]">
            <span>
              Showing page {data.page} of {data.total_pages} ({data.total} total traces)
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded border border-[#263449] bg-[#111B2D] px-2.5 py-1 text-[#F1F5F9] disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                disabled={page >= data.total_pages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded border border-[#263449] bg-[#111B2D] px-2.5 py-1 text-[#F1F5F9] disabled:opacity-40"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Simulated Event Ingest Modal */}
      {ingestOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-lg border border-[#263449] bg-[#111B2D] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#263449] pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#F1F5F9]">
                  Ingest Simulated Execution Event
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  Tests deterministic correlation (signal_id & SHA-256 payload digest). Read-only sandbox.
                </p>
              </div>
              <button
                onClick={() => setIngestOpen(false)}
                className="rounded p-1 text-[#94A3B8] hover:text-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleIngest} className="mt-4 space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">Event Type</label>
                  <select
                    value={ingestType}
                    onChange={(e) => setIngestType(e.target.value)}
                    className="w-full rounded border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 text-[#F1F5F9]"
                  >
                    <option value="WEBHOOK_RECEIVED">WEBHOOK_RECEIVED</option>
                    <option value="SIGNAL_RECEIVED">SIGNAL_RECEIVED</option>
                    <option value="AUTH_CHECK">AUTH_CHECK</option>
                    <option value="RATE_LIMIT_CHECK">RATE_LIMIT_CHECK</option>
                    <option value="ORDER_SUBMITTED">ORDER_SUBMITTED</option>
                    <option value="ORDER_FILLED">ORDER_FILLED</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">Status</label>
                  <select
                    value={ingestStatus}
                    onChange={(e) => setIngestStatus(e.target.value)}
                    className="w-full rounded border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 text-[#F1F5F9]"
                  >
                    <option value="SUCCESS">SUCCESS</option>
                    <option value="DUPLICATE">DUPLICATE</option>
                    <option value="ERROR">ERROR</option>
                    <option value="DELAYED">DELAYED</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">Instrument</label>
                  <input
                    value={ingestInst}
                    onChange={(e) => setIngestInst(e.target.value)}
                    className="w-full rounded border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">Bot ID</label>
                  <input
                    value={ingestBot}
                    onChange={(e) => setIngestBot(e.target.value)}
                    className="w-full rounded border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">Side / Qty</label>
                  <div className="flex gap-2">
                    <select
                      value={ingestSide}
                      onChange={(e) => setIngestSide(e.target.value)}
                      className="rounded border border-[#263449] bg-[#0B1220] px-2 py-1.5 text-[#F1F5F9]"
                    >
                      <option value="BUY">BUY</option>
                      <option value="SELL">SELL</option>
                    </select>
                    <input
                      type="number"
                      step="0.1"
                      value={ingestQty}
                      onChange={(e) => setIngestQty(e.target.value)}
                      className="w-full rounded border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 text-[#F1F5F9]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">Correlation Signal ID</label>
                  <input
                    value={ingestSigId}
                    onChange={(e) => setIngestSigId(e.target.value)}
                    className="w-full rounded border border-[#263449] bg-[#0B1220] px-2.5 py-1.5 font-mono text-xs text-[#F1F5F9]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#263449]">
                <button
                  type="button"
                  onClick={() => setIngestOpen(false)}
                  className="rounded border border-[#263449] bg-[#172338] px-3.5 py-1.5 text-sm text-[#F1F5F9]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={ingesting}
                  className="rounded bg-[#39BDF8] px-4 py-1.5 text-sm font-semibold text-[#080D18] disabled:opacity-50"
                >
                  {ingesting ? "Ingesting..." : "Ingest & Correlate"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
