import React, { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  FileText,
  GitCommitHorizontal,
  LayoutDashboard,
  Menu,
  PlaySquare,
  Radar,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { fetchDashboardSummary, fetchHealth, loadDemoScenarios } from "../api/client";
import type { HealthResponse } from "../types";

const NAV_ITEMS = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/traces", label: "Execution Traces", icon: Activity },
  { to: "/investigations", label: "Investigations", icon: AlertTriangle },
  { to: "/timeline", label: "Timeline Explorer", icon: GitCommitHorizontal },
  { to: "/replay", label: "Replay Lab", icon: PlaySquare },
  { to: "/patterns", label: "Pattern Intelligence", icon: Radar },
  { to: "/reports", label: "Reports", icon: FileText },
  { to: "/settings", label: "Settings", icon: Settings },
];

export const Layout: React.FC = () => {
  const navigate = useNavigate();
  const [searchId, setSearchId] = useState("");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [openIncidents, setOpenIncidents] = useState<number>(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);

  const refreshChrome = async () => {
    try {
      const [h, d] = await Promise.all([fetchHealth(), fetchDashboardSummary()]);
      setHealth(h);
      setOpenIncidents(d.metrics.total_incidents || 0);
    } catch {
      setHealth(null);
    }
  };

  useEffect(() => {
    refreshChrome();
    const timer = window.setInterval(refreshChrome, 15000);
    const handler = () => refreshChrome();
    window.addEventListener("traceforge:refresh", handler);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("traceforge:refresh", handler);
    };
  }, []);

  const handleTraceSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchId.trim();
    if (!trimmed) return;
    if (trimmed.startsWith("trc_")) {
      navigate(`/traces/${trimmed}`);
    } else {
      navigate(`/traces?search=${encodeURIComponent(trimmed)}`);
    }
  };

  const handleQuickLoadDemo = async () => {
    setLoadingDemo(true);
    try {
      await loadDemoScenarios(true);
      window.dispatchEvent(new CustomEvent("traceforge:refresh"));
    } finally {
      setLoadingDemo(false);
    }
  };

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0B1220] border-r border-[#263449]">
      <div>
        <div className="flex items-center justify-between px-4 py-4 border-b border-[#263449]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md border border-[#39BDF8]/40 bg-[#111B2D]">
              <svg viewBox="0 0 24 24" className="h-5 w-5 text-[#39BDF8]" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 12h4l2.5-6 3 12 2.5-6H20" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div>
              <div className="text-sm font-bold tracking-wider text-[#F1F5F9]">
                TRACEFORGE <span className="text-[#39BDF8]">AI</span>
              </div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-[#94A3B8]">
                Flight Recorder
              </div>
            </div>
          </div>
          <button
            className="lg:hidden rounded p-1 text-[#94A3B8] hover:text-[#F1F5F9]"
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="mt-3 space-y-1 px-2.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#172338] text-[#39BDF8] border border-[#39BDF8]/30"
                      : "text-[#94A3B8] hover:bg-[#111B2D] hover:text-[#F1F5F9] border border-transparent"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-[#263449]">
        <div className="rounded-md border border-[#263449] bg-[#111B2D] p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#22C55E]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Read-Only Diagnostic</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[#94A3B8]">
            Zero live order execution. Simulated AlgoHub telemetry & advisory diagnostics only.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#080D18] text-[#F1F5F9] flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-64 h-full">{SidebarContent}</div>
          <div className="flex-1 bg-black/60" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[#263449] bg-[#0B1220]/95 px-4 py-2.5 backdrop-blur">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-md border border-[#263449] bg-[#111B2D] p-1.5 text-[#94A3B8] hover:text-[#F1F5F9]"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>

            <form onSubmit={handleTraceSearch} className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={searchId}
                onChange={(e) => setSearchId(e.target.value)}
                placeholder="Search trace ID (e.g. trc_delta_phantom01) or instrument..."
                className="w-full rounded-md border border-[#263449] bg-[#111B2D] py-1.5 pl-9 pr-3 text-sm text-[#F1F5F9] placeholder-[#94A3B8]/70 focus:border-[#39BDF8] focus:outline-none"
              />
            </form>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => navigate("/investigations")}
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${
                openIncidents > 0
                  ? "border-[#F05252]/40 bg-[#F05252]/10 text-[#F05252]"
                  : "border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>{openIncidents} Incidents</span>
            </button>

            <div
              className={`hidden md:inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${
                health?.status === "ok"
                  ? "border-[#22C55E]/30 bg-[#111B2D] text-[#22C55E]"
                  : "border-[#F05252]/40 bg-[#111B2D] text-[#F05252]"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  health?.status === "ok" ? "bg-[#22C55E]" : "bg-[#F05252]"
                }`}
              />
              <span>{health?.status === "ok" ? "Engine Online" : "Offline"}</span>
            </div>

            <button
              onClick={handleQuickLoadDemo}
              disabled={loadingDemo}
              title="Reload synthetic demo scenarios"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-[#8B7CFF]/40 bg-[#8B7CFF]/10 px-2.5 py-1 text-xs font-medium text-[#8B7CFF] hover:bg-[#8B7CFF]/20 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{loadingDemo ? "Loading..." : "Demo Mode"}</span>
            </button>

            <div className="relative">
              <button
                onClick={() => setProfileOpen((v) => !v)}
                className="inline-flex items-center gap-2 rounded-md border border-[#263449] bg-[#111B2D] px-2.5 py-1 text-xs font-medium text-[#F1F5F9] hover:border-[#39BDF8]/50"
              >
                <UserCheck className="h-3.5 w-3.5 text-[#39BDF8]" />
                <span className="hidden sm:inline">AlgoOps Reviewer</span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-lg border border-[#263449] bg-[#111B2D] p-3 shadow-xl z-50">
                  <div className="text-xs font-semibold text-[#F1F5F9]">
                    AlgoHub Forensic Operator
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#94A3B8]">
                    Techfest 2026–27 Prototype Session
                  </div>
                  <div className="mt-2.5 border-t border-[#263449] pt-2.5 space-y-1.5 text-[11px] text-[#94A3B8]">
                    <div className="flex justify-between">
                      <span>Execution Mode</span>
                      <span className="text-[#22C55E] font-mono">READ_ONLY</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Stored Traces</span>
                      <span className="text-[#F1F5F9] font-mono">{health?.stored_traces ?? 0}</span>
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        navigate("/settings");
                      }}
                      className="flex-1 rounded border border-[#263449] bg-[#172338] py-1 text-xs text-[#39BDF8] hover:border-[#39BDF8]/50"
                    >
                      Safety Settings
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
