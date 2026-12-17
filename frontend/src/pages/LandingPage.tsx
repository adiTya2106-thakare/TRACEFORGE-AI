import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Award,
  CandlestickChart,
  CheckCircle2,
  FileText,
  GitBranch,
  PlaySquare,
  Radar,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";

const SIGNAL_STAGES = [
  {
    id: "signal",
    label: "1. TradingView Signal",
    status: "VERIFIED",
    detail: "Strategy fires BUY 2 BTC-PERP · deterministic signal_id correlated.",
    tone: "forest",
  },
  {
    id: "webhook1",
    label: "2. Primary Webhook",
    status: "DELAYED ACK",
    detail: "SHA-256 fingerprint stored · HTTP 200 acknowledgement delayed past sender timeout.",
    tone: "lime",
  },
  {
    id: "retry",
    label: "3. Duplicate Retry Fork",
    status: "ANOMALY",
    detail: "Equivalent payload hash delivered again · missing idempotency window permits second order.",
    tone: "copper",
  },
  {
    id: "verdict",
    label: "4. Forensic Verdict",
    status: "EXPOSED",
    detail: "Expected 2 BTC vs Observed 4 BTC (+2 BTC excess exposure) · replay & report ready.",
    tone: "copper",
  },
];

const CORE_MODULES = [
  {
    num: "01",
    title: "Unified Execution Trace",
    desc: "Correlates TradingView signals, webhook deliveries, authentication, API calls, and simulated orders under a deterministic trc_delta_* identity.",
    icon: Activity,
  },
  {
    num: "02",
    title: "Interactive Reconstruction Graph",
    desc: "Visualizes chronological execution paths, exact timestamp precision, elapsed deltas, and branching forks when retries split an order flow.",
    icon: GitBranch,
  },
  {
    num: "03",
    title: "Evidence-Grounded AI Investigator",
    desc: "Separates Observed Facts, Rule-Based Findings, and Gemini Explanations—refusing unsupported claims when evidence is absent.",
    icon: Sparkles,
  },
  {
    num: "04",
    title: "Forensic Report Centre",
    desc: "Generates reproducible PDF, HTML, and JSON incident dossiers backed by event IDs, payload hashes, and review status.",
    icon: FileText,
  },
  {
    num: "05",
    title: "Deterministic Replay Lab",
    desc: "Steps through original events side-by-side against counterfactual simulations (such as deduplication) with Level-2 order-book context.",
    icon: PlaySquare,
  },
  {
    num: "06",
    title: "Recurring Pattern Intelligence",
    desc: "Aggregates repeat webhook retries, auth expirations, HTTP 429 limits, and latency spikes across bots without fabricating trends.",
    icon: Radar,
  },
];

export const LandingPage: React.FC = () => {
  const [activeStage, setActiveStage] = useState(SIGNAL_STAGES[2]);

  return (
    <div className="min-h-screen bg-[#F4F1E8] text-[#172B23]">
      {/* Header Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#D9DCD2] bg-[#F4F1E8]/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandLogo variant="dark" showTagline />
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#243D32]">
            <a href="#modules" className="hover:text-[#B85436]">
              Six Modules
            </a>
            <a href="#phantom-case" className="hover:text-[#B85436]">
              Case Study
            </a>
            <a href="#integrations" className="hover:text-[#B85436]">
              Delta &amp; TradingView
            </a>
            <Link to="/app/markets" className="hover:text-[#B85436]">
              Live Markets
            </Link>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link
              to="/app/demo"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#243D32] px-3.5 py-2 text-xs font-semibold text-[#243D32] hover:bg-[#E8DFCD]"
            >
              <Award className="h-3.5 w-3.5" />
              Judge Demo
            </Link>
            <Link
              to="/app"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#243D32] px-4 py-2 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23]"
            >
              Launch Studio
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Editorial Hero */}
      <section className="mx-auto max-w-7xl px-4 pt-14 pb-16 sm:px-6 lg:px-8 lg:pt-20">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#243D32]/20 bg-[#E8DFCD] px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#243D32]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#B85436]" />
              Black Box Execution Intelligence · Techfest AlgoHub Challenge
            </div>

            <h1 className="font-display text-4xl font-bold tracking-tight text-[#172B23] sm:text-5xl lg:text-[54px] lg:leading-[1.06]">
              Every trade has a story.{" "}
              <span className="text-[#243D32] underline decoration-[#D8F36A] decoration-4 underline-offset-8">
                Trace it.
              </span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[#68766D] sm:text-lg">
              TRACEFORGE AI is a forensic execution observability, root-cause investigation, and
              deterministic replay studio for algorithmic trading infrastructure—connecting
              TradingView webhooks, bot decisions, exchange APIs, and order outcomes into one
              verifiable evidence record.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/app"
                className="inline-flex items-center gap-2 rounded-xl bg-[#243D32] px-6 py-3 text-sm font-semibold text-[#D8F36A] shadow-sm hover:bg-[#172B23]"
              >
                Launch Intelligence Studio
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/app/guard"
                className="inline-flex items-center gap-2 rounded-xl border border-[#243D32] bg-white px-5 py-3 text-sm font-semibold text-[#243D32] hover:bg-[#E8DFCD]"
              >
                <ShieldCheck className="h-4 w-4 text-[#243D32]" />
                Pre-Trade Signal Guard
              </Link>
              <Link
                to="/app/demo"
                className="inline-flex items-center gap-2 rounded-xl border border-[#D9DCD2] bg-[#F4F1E8] px-4 py-3 text-sm font-semibold text-[#243D32] hover:bg-[#E8DFCD]"
              >
                <Award className="h-4 w-4 text-[#B85436]" />
                Judge Demo
              </Link>
              <Link
                to="/app/markets"
                className="inline-flex items-center gap-2 rounded-xl border border-[#D9DCD2] bg-[#F4F1E8] px-4 py-3 text-sm font-medium text-[#172B23] hover:bg-[#E8DFCD]"
              >
                <CandlestickChart className="h-4 w-4 text-[#243D32]" />
                Live Delta Feed
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-[#D9DCD2] pt-6 text-xs">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#68766D]">
                  Execution Authority
                </div>
                <div className="mt-1 font-semibold text-[#172B23]">Read-Only Diagnostics</div>
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#68766D]">
                  AlgoHub Focus
                </div>
                <div className="mt-1 font-semibold text-[#172B23]">Trading Bot &amp; APIs</div>
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#68766D]">
                  AI Grounding
                </div>
                <div className="mt-1 font-semibold text-[#172B23]">Evidence-Constrained</div>
              </div>
            </div>
          </div>

          {/* Interactive Forensic Execution Signal Graph */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-[#D9DCD2] bg-[#243D32] p-6 text-[#F4F1E8] shadow-lg">
              <div className="flex items-center justify-between border-b border-[#345446] pb-3">
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#D8F36A]">
                    Live Execution Reconstruction Preview
                  </div>
                  <div className="mt-0.5 font-mono text-xs text-[#C7D3CC]">
                    Trace: trc_delta_phantom01 · BTC-PERP (Simulated Incident)
                  </div>
                </div>
                <span className="rounded-full bg-[#B85436] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-white">
                  Double Execution
                </span>
              </div>

              <div className="mt-5 overflow-x-auto">
                <svg
                  viewBox="0 0 560 220"
                  className="w-full h-auto"
                  role="img"
                  aria-label="Execution trace graph illustrating branching duplicate retry"
                >
                  {/* Verified Primary Path */}
                  <path
                    d="M 48 92 L 170 92 L 300 54 L 460 54"
                    fill="none"
                    stroke="#D8F36A"
                    strokeWidth="2.5"
                    className="signal-flow-line"
                  />
                  {/* Branching Anomaly Path */}
                  <path
                    d="M 170 92 C 220 92, 235 162, 300 162 L 460 162"
                    fill="none"
                    stroke="#B85436"
                    strokeWidth="2.5"
                    className="signal-flow-line"
                  />

                  {/* Nodes */}
                  <g onClick={() => setActiveStage(SIGNAL_STAGES[0])} className="cursor-pointer">
                    <circle cx="48" cy="92" r="16" fill="#172B23" stroke="#D8F36A" strokeWidth="2.5" />
                    <text x="48" y="96" textAnchor="middle" fill="#D8F36A" fontSize="10" fontFamily="IBM Plex Mono">
                      TV
                    </text>
                    <text x="48" y="128" textAnchor="middle" fill="#F4F1E8" fontSize="10" fontFamily="Manrope">
                      Signal 2 BTC
                    </text>
                  </g>

                  <g onClick={() => setActiveStage(SIGNAL_STAGES[1])} className="cursor-pointer">
                    <circle cx="170" cy="92" r="16" fill="#172B23" stroke="#D8F36A" strokeWidth="2.5" />
                    <text x="170" y="96" textAnchor="middle" fill="#D8F36A" fontSize="10" fontFamily="IBM Plex Mono">
                      WH1
                    </text>
                    <text x="170" y="128" textAnchor="middle" fill="#F4F1E8" fontSize="10" fontFamily="Manrope">
                      Timeout Ack
                    </text>
                  </g>

                  <g onClick={() => setActiveStage(SIGNAL_STAGES[1])} className="cursor-pointer">
                    <rect x="280" y="34" width="196" height="40" rx="8" fill="#172B23" stroke="#D8F36A" strokeWidth="1.5" />
                    <text x="378" y="52" textAnchor="middle" fill="#D8F36A" fontSize="10" fontFamily="IBM Plex Mono">
                      ORDER #1 · FILLED 2 BTC
                    </text>
                    <text x="378" y="66" textAnchor="middle" fill="#C7D3CC" fontSize="9" fontFamily="Manrope">
                      hash 9f3c...a410
                    </text>
                  </g>

                  <g onClick={() => setActiveStage(SIGNAL_STAGES[2])} className="cursor-pointer">
                    <rect x="280" y="140" width="196" height="44" rx="8" fill="#B85436" fillOpacity="0.22" stroke="#B85436" strokeWidth="1.8" />
                    <text x="378" y="159" textAnchor="middle" fill="#F4F1E8" fontSize="10" fontFamily="IBM Plex Mono">
                      RETRY WH2 → ORDER #2 · +2 BTC
                    </text>
                    <text x="378" y="175" textAnchor="middle" fill="#F4F1E8" fontSize="9" fontFamily="Manrope">
                      Same hash · Total 4 BTC exposure
                    </text>
                  </g>
                </svg>
              </div>

              {/* Interactive Stage Selector */}
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SIGNAL_STAGES.map((stage) => {
                  const selected = activeStage.id === stage.id;
                  return (
                    <button
                      key={stage.id}
                      type="button"
                      onClick={() => setActiveStage(stage)}
                      className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                        selected
                          ? "border-[#D8F36A] bg-[#172B23] text-[#F4F1E8]"
                          : "border-[#345446] bg-[#172B23]/40 text-[#C7D3CC] hover:bg-[#172B23]"
                      }`}
                    >
                      <div className="font-mono text-[10px] uppercase text-[#D8F36A]">
                        {stage.status}
                      </div>
                      <div className="mt-0.5 text-xs font-semibold truncate">{stage.label}</div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 rounded-lg border border-[#345446] bg-[#172B23] p-3 text-xs text-[#DCE4DF]">
                <span className="font-mono text-[#D8F36A] uppercase">{activeStage.label}:</span>{" "}
                {activeStage.detail}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Six Core Modules */}
      <section id="modules" className="border-t border-[#D9DCD2] bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <div className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#B85436]">
              Architecture &amp; Capabilities
            </div>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#172B23]">
              Six integrated forensic workspaces
            </h2>
            <p className="mt-2 text-sm text-[#68766D]">
              Each module runs in its own focused workspace backed by FastAPI, SQLite persistence,
              deterministic investigation rules, and evidence-constrained Gemini analysis.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {CORE_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <div
                  key={mod.num}
                  className="rounded-xl border border-[#D9DCD2] bg-[#F4F1E8]/55 p-6 transition-colors hover:border-[#243D32]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#B85436]">MODULE {mod.num}</span>
                    <div className="rounded-lg bg-[#243D32] p-2 text-[#D8F36A]">
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <h3 className="mt-4 font-display text-lg font-semibold text-[#172B23]">
                    {mod.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#68766D]">{mod.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Phantom Double-Execution Case Study & Integrations */}
      <section id="phantom-case" className="border-t border-[#D9DCD2] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 rounded-2xl border border-[#D9DCD2] bg-white p-7">
            <div className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#B85436]">
              Signature Case Study · Simulated Integration Risk
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold text-[#172B23]">
              Phantom Double-Execution: Why 2 BTC-PERP Became 4 BTC-PERP
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#68766D]">
              In automated TradingView webhook setups, transient HTTP acknowledgement delays can
              cause sender timeouts and automatic retries. Without payload-hash deduplication or
              idempotency keys, a simulated bot processes both deliveries independently—doubling
              market exposure while appearing healthy at the HTTP layer.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-[#D9DCD2] bg-[#F4F1E8] p-3">
                <div className="font-mono text-[10px] uppercase text-[#68766D]">Intended Exposure</div>
                <div className="mt-1 font-display text-xl font-bold text-[#243D32]">2.0 BTC-PERP</div>
              </div>
              <div className="rounded-lg border border-[#B85436]/40 bg-[#B85436]/10 p-3">
                <div className="font-mono text-[10px] uppercase text-[#8F3A20]">Observed Exposure</div>
                <div className="mt-1 font-display text-xl font-bold text-[#B85436]">4.0 BTC-PERP</div>
              </div>
              <div className="rounded-lg border border-[#243D32]/25 bg-[#D8F36A]/45 p-3">
                <div className="font-mono text-[10px] uppercase text-[#172B23]">Counterfactual Fix</div>
                <div className="mt-1 font-display text-xl font-bold text-[#172B23]">+2.0 Prevented</div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/app/investigations/trc_delta_phantom01"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#243D32] px-4 py-2 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23]"
              >
                Inspect Phantom Dossier
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/app/replay/trc_delta_phantom01"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#243D32] px-4 py-2 text-xs font-semibold text-[#243D32] hover:bg-[#E8DFCD]"
              >
                Compare Counterfactual Replay
              </Link>
            </div>
          </div>

          <div id="integrations" className="lg:col-span-5 rounded-2xl border border-[#D9DCD2] bg-[#E8DFCD] p-7">
            <div className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#243D32]">
              Live Connectivity &amp; Safety Model
            </div>
            <h3 className="mt-2 font-display text-xl font-bold text-[#172B23]">
              Delta Exchange India &amp; TradingView Ready
            </h3>
            <ul className="mt-4 space-y-3 text-sm text-[#172B23]">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#243D32]" />
                <span>
                  <strong>Public Delta India REST &amp; WebSocket:</strong> Real BTCUSD/ETHUSD
                  tickers, candles, L2 depth, and trades without private keys.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#243D32]" />
                <span>
                  <strong>TradingView Webhook Receiver:</strong> Validated alert ingestion that
                  labels external webhook deliveries separately from local tests.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#243D32]" />
                <span>
                  <strong>Zero Official Endorsement Claim:</strong> Built as an independent
                  prototype for the Delta Exchange AlgoHub Challenge; never places real orders.
                </span>
              </li>
            </ul>
            <Link
              to="/app/integrations"
              className="mt-6 inline-flex items-center gap-1.5 rounded-lg bg-[#172B23] px-4 py-2 text-xs font-semibold text-[#F4F1E8] hover:bg-[#243D32]"
            >
              Open Integrations Centre
              <ArrowRight className="h-3.5 w-3.5 text-[#D8F36A]" />
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#243D32] py-8 text-[#C7D3CC]">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <BrandLogo variant="light" compact />
          <div className="text-xs">
            TRACEFORGE AI · The Black Box Intelligence System for Algo Trading · Read-Only Diagnostic Prototype
          </div>
          <div className="flex items-center gap-4 text-xs">
            <Link to="/app" className="text-[#D8F36A] hover:underline">
              Studio
            </Link>
            <Link to="/app/demo" className="hover:text-white">
              Judge Demo
            </Link>
            <Link to="/app/reports" className="hover:text-white">
              Reports
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
