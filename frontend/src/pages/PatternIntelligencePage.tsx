import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Info, Radar, ShieldAlert } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchPatterns } from "../api/client";
import type { PatternIntelligence } from "../types";
import { EmptyState, ErrorState, LoadingState } from "../components/EmptyState";
import { StatusBadge } from "../components/StatusBadge";

const PATTERN_TO_CATEGORY: Record<string, string> = {
  REPEATED_WEBHOOK_RETRY: "DUPLICATE_EXECUTION",
  DUPLICATE_ORDER_SUBMISSION: "DUPLICATE_EXECUTION",
  AUTH_FAILURE: "AUTH",
  RATE_LIMIT_REJECTION: "EXCHANGE",
  DELAYED_ACK: "NETWORK",
  PARTIAL_FILL: "LIQUIDITY",
  UNEXPECTED_SLIPPAGE: "SLIPPAGE",
};

export const PatternIntelligencePage: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<PatternIntelligence | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchPatterns();
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load pattern intelligence.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <LoadingState message="Analyzing recurring execution patterns..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data || data.total_traces_analyzed === 0) {
    return (
      <EmptyState
        title="Insufficient Data for Pattern Intelligence"
        description="Load demo scenarios or ingest execution traces to identify recurring anomalies across bots."
        actionLabel="Go to Overview"
        onAction={() => navigate("/")}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">
          Recurring Pattern Intelligence
        </h1>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Cross-trace aggregation identifying repeated retries, duplicate orders, auth drift, rate limits, slippage, and partial fills.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-[#39BDF8]/30 bg-[#39BDF8]/5 p-4 text-xs text-[#F1F5F9]">
        <Info className="h-4 w-4 shrink-0 text-[#39BDF8] mt-0.5" />
        <div>
          <span className="font-semibold text-[#39BDF8]">Dataset Scope Notice: </span>
          {data.dataset_adequacy_note}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {data.category_counts.map((c) => (
          <div
            key={c.category}
            onClick={() => navigate(`/investigations?category=${encodeURIComponent(c.category)}`)}
            className="cursor-pointer rounded-lg border border-[#263449] bg-[#111B2D] p-3.5 hover:border-[#39BDF8]/50"
          >
            <StatusBadge value={c.category} />
            <div className="mt-2 text-2xl font-semibold font-mono text-[#F1F5F9]">{c.count}</div>
            <div className="text-[11px] text-[#94A3B8]">Click to inspect incidents</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-4">
          <h3 className="text-sm font-semibold text-[#F1F5F9]">Pattern Frequency Across Traces</h3>
          <p className="text-xs text-[#94A3B8]">Count of traces exhibiting each deterministic pattern</p>
          <div className="mt-4 h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.patterns}>
                <CartesianGrid stroke="#263449" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="pattern_type" stroke="#94A3B8" fontSize={10} />
                <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#172338",
                    borderColor: "#263449",
                    color: "#F1F5F9",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="affected_trace_count" fill="#8B7CFF" radius={[4, 4, 0, 0]} name="Affected Traces" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-[#263449] bg-[#111B2D] p-4">
          <h3 className="text-sm font-semibold text-[#F1F5F9]">Affected Bot Workflows</h3>
          <p className="text-xs text-[#94A3B8]">Execution traces vs incidents grouped by Bot ID</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#263449] text-[#94A3B8] uppercase">
                <tr>
                  <th className="py-2">Bot ID</th>
                  <th className="py-2">Total Traces</th>
                  <th className="py-2">Incidents</th>
                  <th className="py-2">Incident Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#263449]">
                {data.bot_breakdown.map((b) => {
                  const rate = b.traces ? Math.round((b.incidents / b.traces) * 100) : 0;
                  return (
                    <tr
                      key={b.bot_id}
                      onClick={() => navigate(`/traces?bot_id=${encodeURIComponent(b.bot_id)}`)}
                      className="cursor-pointer hover:bg-[#172338]/60"
                    >
                      <td className="py-2.5 font-mono text-[#39BDF8]">{b.bot_id}</td>
                      <td className="py-2.5 font-mono text-[#F1F5F9]">{b.traces}</td>
                      <td className="py-2.5 font-mono text-[#F05252]">{b.incidents}</td>
                      <td className="py-2.5 font-mono text-[#94A3B8]">{rate}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F1F5F9]">
          <Radar className="h-4 w-4 text-[#39BDF8]" />
          <span>Detected Recurring Patterns ({data.patterns.length})</span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {data.patterns.map((p) => {
            const cat = PATTERN_TO_CATEGORY[p.pattern_type];
            return (
              <div key={p.pattern_id} className="rounded-lg border border-[#263449] bg-[#111B2D] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusBadge value={p.severity} />
                    <button
                      onClick={() =>
                        navigate(cat ? `/investigations?category=${cat}` : "/investigations")
                      }
                      className="text-left text-sm font-semibold text-[#F1F5F9] hover:text-[#39BDF8]"
                    >
                      {p.title}
                    </button>
                  </div>
                  <span className="rounded border border-[#263449] bg-[#172338] px-2 py-0.5 font-mono text-xs text-[#39BDF8]">
                    {p.affected_trace_count} trace(s)
                  </span>
                </div>

                <p className="text-xs text-[#94A3B8] leading-relaxed">{p.description}</p>

                <div className="flex flex-wrap gap-4 font-mono text-[11px] text-[#94A3B8]">
                  <span>
                    First Observed:{" "}
                    {p.first_observed_at ? new Date(p.first_observed_at).toISOString().slice(0, 19) + "Z" : "—"}
                  </span>
                  <span>
                    Most Recent:{" "}
                    {p.most_recent_at ? new Date(p.most_recent_at).toISOString().slice(0, 19) + "Z" : "—"}
                  </span>
                </div>

                <div className="text-[11px] text-[#F5B942]">{p.evidence_note}</div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#94A3B8]">Traces:</span>
                  {p.affected_trace_ids.map((tid) => (
                    <button
                      key={tid}
                      onClick={() => navigate(`/traces/${tid}`)}
                      className="rounded border border-[#263449] bg-[#0B1220] px-2 py-0.5 font-mono text-[11px] text-[#39BDF8] hover:border-[#39BDF8]"
                    >
                      {tid}
                    </button>
                  ))}
                  {cat && (
                    <button
                      onClick={() => navigate(`/investigations?category=${cat}`)}
                      className="ml-auto text-[11px] font-medium text-[#8B7CFF] hover:underline"
                    >
                      View Related Incidents →
                    </button>
                  )}
                </div>

                <div className="flex items-start gap-2 rounded border border-[#263449] bg-[#0B1220] p-2.5 text-xs text-[#F1F5F9]">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-[#F5B942] mt-0.5" />
                  <span>{p.recommendation}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
