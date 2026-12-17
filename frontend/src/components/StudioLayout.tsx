import React, { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Award,
  CandlestickChart,
  Command,
  Cpu,
  Database,
  FileText,
  FlaskConical,
  GitCommitHorizontal,
  LayoutDashboard,
  Menu,
  PlaySquare,
  PlugZap,
  Radar,
  Radio,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { loadDemoScenarios } from "../api/client";
import { useTraceContext } from "../context/TraceContext";
import { BrandLogo } from "./BrandLogo";

export const StudioLayout: React.FC = () => {
  const navigate = useNavigate();
  const {
    selectedTraceId,
    setSelectedTraceId,
    health,
    openIncidents,
    wsStatus,
    liveNotice,
    clearLiveNotice,
    refreshChrome,
  } = useTraceContext();

  const [searchId, setSearchId] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [loadingDemo, setLoadingDemo] = useState(false);

  const navGroups: Array<{
    label: string;
    items: Array<{
      to: string;
      label: string;
      icon: React.FC<{ className?: string }>;
      end?: boolean;
      matchPrefix?: string;
    }>;
  }> = [
    {
      label: "Studio",
      items: [
        { to: "/app", label: "Overview", icon: LayoutDashboard, end: true },
        { to: "/app/markets", label: "Live Markets", icon: CandlestickChart },
        { to: "/app/guard", label: "Signal Guard", icon: ShieldCheck },
        { to: "/app/demo", label: "Judge Demo", icon: Award },
      ],
    },
    {
      label: "Forensics",
      items: [
        { to: "/app/traces", label: "Execution Traces", icon: Activity },
        { to: "/app/investigations", label: "Investigations", icon: AlertTriangle },
        {
          to: selectedTraceId ? `/app/timeline/${selectedTraceId}` : "/app/timeline",
          matchPrefix: "/app/timeline",
          label: "Execution Graph",
          icon: GitCommitHorizontal,
        },
        {
          to: selectedTraceId ? `/app/replay/${selectedTraceId}` : "/app/replay",
          matchPrefix: "/app/replay",
          label: "Replay Lab",
          icon: PlaySquare,
        },
        { to: "/app/scenario-lab", label: "Scenario Lab", icon: FlaskConical },
      ],
    },
    {
      label: "Intelligence & Ops",
      items: [
        { to: "/app/patterns", label: "Pattern Intelligence", icon: Radar },
        {
          to: selectedTraceId ? `/app/reports/${selectedTraceId}` : "/app/reports",
          matchPrefix: "/app/reports",
          label: "Report Centre",
          icon: FileText,
        },
        { to: "/app/integrations", label: "Integrations", icon: PlugZap },
        { to: "/app/settings", label: "Settings", icon: Settings },
      ],
    },
  ];

  const allQuickLinks = navGroups.flatMap((g) => g.items);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = searchId.trim();
    if (!cleaned) return;
    if (cleaned.startsWith("trc_")) {
      setSelectedTraceId(cleaned);
      navigate(`/app/traces/${encodeURIComponent(cleaned)}`);
    } else {
      navigate(`/app/traces?q=${encodeURIComponent(cleaned)}`);
    }
    setSearchId("");
    setMobileOpen(false);
  };

  const handleLoadDemo = async () => {
    setLoadingDemo(true);
    try {
      await loadDemoScenarios(false);
      await refreshChrome();
      window.dispatchEvent(new CustomEvent("traceforge:refresh"));
    } finally {
      setLoadingDemo(false);
    }
  };

  const deltaLive = health?.delta_ws_connected;
  const geminiReady = health?.ai_status === "gemini_ready";

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#243D32] text-[#F4F1E8]">
      <div className="flex h-16 items-center justify-between border-b border-[#345446] px-4">
        <Link to="/" onClick={() => setMobileOpen(false)} className="focus:outline-none">
          <BrandLogo variant="light" showTagline />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-[#C7D3CC] hover:bg-[#172B23] lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-3 pt-3 pb-1">
        <div className="rounded-lg border border-[#345446] bg-[#172B23]/80 px-3 py-2">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[#9EB2A7]">
            <span>Active Trace Context</span>
            <Link
              to={`/app/traces/${selectedTraceId}`}
              className="text-[#D8F36A] hover:underline"
              onClick={() => setMobileOpen(false)}
            >
              Inspect
            </Link>
          </div>
          <div className="mt-1 truncate font-mono text-xs font-medium text-[#F4F1E8]">
            {selectedTraceId}
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3" aria-label="Studio Navigation">
        {navGroups.map((group) => (
          <div key={group.label}>
            <div className="mb-1.5 px-3 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9EB2A7]">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.label}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-[#D8F36A] text-[#172B23] shadow-sm font-semibold"
                          : "text-[#DCE4DF] hover:bg-[#172B23] hover:text-white"
                      }`
                    }
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.to === "/app/investigations" && openIncidents > 0 && (
                      <span className="rounded-full bg-[#B85436] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                        {openIncidents}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-[#345446] p-3.5 space-y-2.5">
        <div className="rounded-lg bg-[#172B23] p-3 text-xs">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#D8F36A]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Read-Only Forensics
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[#C7D3CC]">
            Execution orders remain simulated. Public Delta feeds carry zero private trading authority.
          </p>
        </div>

        <Link
          to="/"
          className="flex items-center justify-between rounded-lg border border-[#345446] px-3 py-2 text-xs font-medium text-[#DCE4DF] hover:bg-[#172B23]"
        >
          <span>Product Overview Page</span>
          <ArrowUpRight className="h-3.5 w-3.5 text-[#D8F36A]" />
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F4F1E8] text-[#172B23]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[#172B23]/20 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-72 max-w-[85vw]">{sidebarContent}</div>
          <div
            className="flex-1 bg-[#172B23]/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#D9DCD2] bg-[#F4F1E8]/95 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-[#D9DCD2] bg-white p-2 text-[#172B23] hover:bg-[#E8DFCD] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            <form onSubmit={handleSearch} className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#68766D]" />
              <input
                type="text"
                value={searchId}
                onChange={(e) => setSearchId(e.target.value)}
                placeholder="Jump to Trace ID (trc_delta_phantom01) or keyword..."
                aria-label="Search trace ID"
                className="w-full rounded-lg border border-[#D9DCD2] bg-white py-1.5 pl-9 pr-16 font-mono text-xs text-[#172B23] placeholder-[#68766D] focus:border-[#243D32] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                title="Command Palette (Ctrl+K)"
                className="absolute right-2 top-1/2 -translate-y-1/2 hidden sm:inline-flex items-center gap-1 rounded border border-[#D9DCD2] bg-[#F4F1E8] px-1.5 py-0.5 font-mono text-[10px] text-[#68766D] hover:text-[#172B23]"
              >
                <Command className="h-2.5 w-2.5" />K
              </button>
            </form>
          </div>

          <div className="flex items-center gap-2">
            {/* Live Health Status Pills */}
            <Link
              to="/app/integrations"
              className={`hidden xl:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium ${
                health?.database_connected
                  ? "border-[#243D32]/25 bg-white text-[#243D32]"
                  : "border-[#B85436]/40 bg-[#B85436]/10 text-[#8F3A20]"
              }`}
              title="Backend API & SQLite Health"
            >
              <Database className="h-3 w-3" />
              {health?.database_connected ? `SQLite (${health.stored_traces})` : "API Offline"}
            </Link>

            <Link
              to="/app/markets"
              className={`hidden md:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium ${
                deltaLive
                  ? "border-[#243D32]/30 bg-[#D8F36A]/55 text-[#172B23]"
                  : "border-[#D9DCD2] bg-white text-[#68766D]"
              }`}
              title="Delta Exchange India Public WebSocket"
            >
              <Radio className={`h-3 w-3 ${deltaLive ? "text-[#243D32]" : "text-[#68766D]"}`} />
              Delta {deltaLive ? "WS Live" : health?.delta_ws_state || "Standby"}
            </Link>

            <span
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium ${
                wsStatus === "live"
                  ? "border-[#243D32]/25 bg-white text-[#243D32]"
                  : "border-[#D9DCD2] bg-white text-[#68766D]"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  wsStatus === "live" ? "bg-[#243D32]" : "bg-[#B85436]"
                }`}
              />
              Stream {wsStatus}
            </span>

            <Link
              to="/app/settings"
              className={`hidden md:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium ${
                geminiReady
                  ? "border-[#243D32]/30 bg-[#243D32] text-[#D8F36A]"
                  : "border-[#C27D1A]/40 bg-[#E8DFCD] text-[#172B23]"
              }`}
            >
              {geminiReady ? <Sparkles className="h-3 w-3" /> : <Cpu className="h-3 w-3" />}
              {geminiReady ? "Gemini Ready" : "Deterministic"}
            </Link>

            <button
              type="button"
              onClick={handleLoadDemo}
              disabled={loadingDemo}
              className="rounded-lg border border-[#243D32] bg-[#243D32] px-3 py-1.5 text-xs font-semibold text-[#D8F36A] hover:bg-[#172B23] disabled:opacity-50"
            >
              {loadingDemo ? "Loading..." : "Load Demo"}
            </button>
          </div>
        </header>

        {liveNotice && (
          <div className="flex items-center justify-between border-b border-[#243D32]/20 bg-[#D8F36A]/45 px-4 py-1.5 font-mono text-xs text-[#172B23] lg:px-8">
            <span>
              <strong>LIVE STREAM:</strong> {liveNotice}
            </span>
            <button
              type="button"
              onClick={clearLiveNotice}
              className="text-[11px] font-semibold underline hover:no-underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1460px] flex-1 p-4 lg:p-8">
          <Outlet />
        </main>
      </div>

      {/* Command Palette Modal */}
      {paletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-[#172B23]/55 pt-24 p-4 backdrop-blur-sm"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-[#D9DCD2] bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-[#D9DCD2] px-4 py-3">
              <Search className="h-4 w-4 text-[#68766D]" />
              <input
                autoFocus
                type="text"
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && paletteQuery.trim().startsWith("trc_")) {
                    const id = paletteQuery.trim();
                    setSelectedTraceId(id);
                    navigate(`/app/traces/${encodeURIComponent(id)}`);
                    setPaletteOpen(false);
                    setPaletteQuery("");
                  }
                }}
                placeholder="Type route name or paste Trace ID (trc_...)..."
                className="w-full bg-transparent text-sm text-[#172B23] placeholder-[#68766D] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                className="rounded px-2 py-0.5 font-mono text-[10px] bg-[#F4F1E8] text-[#68766D]"
              >
                ESC
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-2 space-y-1">
              {allQuickLinks
                .filter((item) =>
                  item.label.toLowerCase().includes(paletteQuery.trim().toLowerCase())
                )
                .map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        navigate(item.to);
                        setPaletteOpen(false);
                        setPaletteQuery("");
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-[#172B23] hover:bg-[#F4F1E8]"
                    >
                      <span className="flex items-center gap-2.5 font-medium">
                        <Icon className="h-4 w-4 text-[#243D32]" />
                        {item.label}
                      </span>
                      <span className="font-mono text-[11px] text-[#68766D]">{item.to}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
