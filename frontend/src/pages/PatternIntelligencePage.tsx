import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Radar, RefreshCw } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchPatterns, loadDemoScenarios } from "../api/client";
import { EmptyState, ErrorState, LoadingState } from "../components/EmptyState";
import { StatusBadge } from "../components/StatusBadge";
import { useTraceContext } from "../context/TraceContext";
import type { PatternIntelligence } from "../types";

export const PatternIntelligencePage: React.FC = () => {
  const navigate = useNavigate();
  const { setSelectedTraceId, refreshChrome } = useTraceContext();
  const [data, setData] = useState<PatternIntelligence | null>(null);
  const [selectedPatternId, setSelectedPatternId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPatterns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchPatterns();
      setData(res);
      if (res.patterns.length > 0) {
        setSelectedPatternId((prev) => prev || res.patterns[0].pattern_id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load pattern intelligence");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPatterns();
    const handler = () => loadPatterns();
    window.addEventListener("traceforge:refresh", handler);
    return () => window.removeEventListener("traceforge:refresh", handler);
  }, [loadPatterns]);

  if (loading) return <LoadingState message="Aggregating recurring patterns across traces..." />;
  if (error) return <ErrorState message={error} onRetry={loadPatterns} />;
  if (!data || data.total_traces_analyzed === 0) {
    return (
      <EmptyState
        title="No Execution Patterns Computed Yet"
        description="Load demo incidents or run Scenario Lab simulations to detect cross-trace anomalies."
        actionLabel="Load Demo Scenarios"
        onAction={async () => {
          await loadDemoScenarios(false);
          await refreshChrome();
          loadPatterns();
        }}
      />
    );
  }

  const activePattern =
    data.patterns.find((p) => p.pattern_id === selectedPatternId) || data.patterns[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-[#D9DCD2] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B85436]">
            Module 06 · Cross-Trace Systemic Analysis
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#172B23]">
            Recurring Pattern Intelligence
          </h1>
          <p className="mt-1 text-sm text-[#68766D]">
            Every pattern count, frequency chart, and bot breakdown is calculated strictly from
            stored incidents in SQLite.
          </p>
        </div>

        <button
          type="button"
          onClick={loadPatterns}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCD2] bg-white px-3.5 py-2 text-xs font-medium text-[#172B23] hover:bg-[#E8DFCD]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Recompute Patterns
        </button>
      </div>

      {/* Adequacy Note */}
      <div className="flex items-start gap-2.5 rounded-xl border border-[#D9DCD2] bg-[#E8DFCD] px-4 py-3 text-xs text-[#172B23]">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#8F5A10]" />
        <div>
          <strong>Dataset Adequacy ({data.total_traces_analyzed} traces · {data.total_incidents_analyzed} incidents):</strong>{" "}
          {data.dataset_adequacy_note}
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#D9DCD2] bg-white p-6">
          <h3 className="font-display text-base font-bold text-[#172B23]">
            Incident Frequency by Category
          </h3>
          <div className="mt-4 h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.category_counts}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8DFCD" />
                <XAxis dataKey="category" stroke="#68766D" fontSize={11} />
                <YAxis stroke="#68766D" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#D9DCD2",
                    color: "#172B23",
                    borderRadius: 8,
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {data.category_counts.map((c, idx) => (
                    <Cell
                      key={c.category}
                      fill={idx === 0 ? "#B85436" : idx === 1 ? "#243D32" : "#68766D"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[#D9DCD2] bg-white p-6">
          <h3 className="font-display text-base font-bold text-[#172B23]">
            Bot Reliability Breakdown
          </h3>
          <div className="mt-4 space-y-2.5">
            {data.bot_breakdown.map((b) => (
              <div
                key={b.bot_id}
                className="flex items-center justify-between rounded-xl border border-[#E8DFCD] bg-[#F4F1E8]/70 px-4 py-2.5 text-xs"
              >
                <span className="font-mono font-semibold text-[#172B23]">{b.bot_id}</span>
                <div className="flex items-center gap-3 font-mono">
                  <span className="text-[#68766D]">{b.traces} traces</span>
                  <span className="rounded bg-[#B85436]/12 px-2 py-0.5 font-semibold text-[#8F3A20]">
                    {b.incidents} incidents
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Pattern Cards + Associated Trace Drill-down */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6 space-y-3">
          {data.patterns.map((p) => {
            const active = activePattern?.pattern_id === p.pattern_id;
            return (
              <button
                key={p.pattern_id}
                type="button"
                onClick={() => setSelectedPatternId(p.pattern_id)}
                className={`w-full rounded-2xl border p-5 text-left transition-all ${
                  active
                    ? "border-[#243D32] bg-[#D8F36A]/25 ring-1 ring-[#243D32]"
                    : "border-[#D9DCD2] bg-white hover:border-[#243D32]/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#243D32]">
                    <Radar className="h-3.5 w-3.5" />
                    {p.affected_trace_count} affected traces
                  </span>
                  <StatusBadge value={p.severity} />
                </div>
                <h3 className="mt-2 font-display text-base font-bold text-[#172B23]">{p.title}</h3>
                <p className="mt-1 text-xs text-[#68766D]">{p.description}</p>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-6">
          {activePattern && (
            <div className="sticky top-20 rounded-2xl border border-[#243D32] bg-white p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#E8DFCD] pb-3">
                <div>
                  <div className="font-mono text-[10px] uppercase text-[#B85436]">
                    Pattern Drill-Down
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#172B23]">
                    {activePattern.title}
                  </h3>
                </div>
                <StatusBadge value={activePattern.severity} />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-[#F4F1E8] p-3">
                  <div className="font-mono text-[10px] uppercase text-[#68766D]">
                    First Observed
                  </div>
                  <div className="mt-1 font-mono text-[#172B23]">
                    {activePattern.first_observed_at || "—"}
                  </div>
                </div>
                <div className="rounded-lg bg-[#F4F1E8] p-3">
                  <div className="font-mono text-[10px] uppercase text-[#68766D]">Most Recent</div>
                  <div className="mt-1 font-mono text-[#172B23]">
                    {activePattern.most_recent_at || "—"}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#243D32] p-4 text-xs text-[#F4F1E8]">
                <div className="font-mono text-[10px] uppercase text-[#D8F36A]">
                  Recommended Preventive Action
                </div>
                <p className="mt-1 leading-relaxed">{activePattern.recommendation}</p>
              </div>

              <div>
                <div className="font-mono text-[10px] uppercase text-[#68766D] mb-2">
                  Associated Execution Traces (Click to inspect)
                </div>
                <div className="flex flex-wrap gap-2">
                  {activePattern.affected_trace_ids.map((tid) => (
                    <button
                      key={tid}
                      type="button"
                      onClick={() => {
                        setSelectedTraceId(tid);
                        navigate(`/app/investigations/${encodeURIComponent(tid)}`);
                      }}
                      className="rounded-lg border border-[#243D32]/30 bg-[#F4F1E8] px-3 py-1.5 font-mono text-xs font-semibold text-[#243D32] hover:bg-[#D8F36A]"
                    >
                      {tid} →
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
