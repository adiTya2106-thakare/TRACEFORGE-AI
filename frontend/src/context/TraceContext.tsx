import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { fetchDashboardSummary, fetchHealth } from "../api/client";
import type { HealthResponse } from "../types";

export interface LiveTickerEvent {
  symbol: string;
  mark_price?: number;
  spot_price?: number;
  close?: number;
  best_bid?: number;
  best_ask?: number;
  received_at?: string;
}

interface TraceContextValue {
  selectedTraceId: string;
  setSelectedTraceId: (traceId: string) => void;
  health: HealthResponse | null;
  openIncidents: number;
  wsStatus: "connecting" | "live" | "offline";
  liveNotice: string | null;
  clearLiveNotice: () => void;
  liveTickers: Record<string, LiveTickerEvent>;
  offlineFallbackMode: boolean;
  setOfflineFallbackMode: (val: boolean) => void;
  refreshChrome: () => Promise<void>;
}

const STORAGE_KEY = "traceforge:selectedTraceId";
const OFFLINE_KEY = "traceforge:offlineFallback";

const TraceContext = createContext<TraceContextValue | null>(null);

export const TraceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [selectedTraceId, setSelectedTraceIdState] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) || "trc_delta_phantom01";
    } catch {
      return "trc_delta_phantom01";
    }
  });
  const [offlineFallbackMode, setOfflineFallbackState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(OFFLINE_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [openIncidents, setOpenIncidents] = useState<number>(0);
  const [wsStatus, setWsStatus] = useState<"connecting" | "live" | "offline">("connecting");
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const [liveTickers, setLiveTickers] = useState<Record<string, LiveTickerEvent>>({});
  const wsRef = useRef<WebSocket | null>(null);

  const setSelectedTraceId = useCallback((traceId: string) => {
    if (!traceId) return;
    setSelectedTraceIdState(traceId);
    try {
      localStorage.setItem(STORAGE_KEY, traceId);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setOfflineFallbackMode = useCallback((val: boolean) => {
    setOfflineFallbackState(val);
    try {
      localStorage.setItem(OFFLINE_KEY, String(val));
    } catch {
      // ignore
    }
  }, []);

  const refreshChrome = useCallback(async () => {
    try {
      const [h, d] = await Promise.all([fetchHealth(), fetchDashboardSummary()]);
      setHealth(h);
      setOpenIncidents(d.metrics.total_incidents || 0);
    } catch {
      setHealth(null);
    }
  }, []);

  useEffect(() => {
    refreshChrome();
    const timer = window.setInterval(refreshChrome, 15000);
    const handler = () => refreshChrome();
    window.addEventListener("traceforge:refresh", handler);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("traceforge:refresh", handler);
    };
  }, [refreshChrome]);

  useEffect(() => {
    let closedByUser = false;
    let reconnectTimer: number | undefined;
    let pingTimer: number | undefined;

    const connectWs = () => {
      if (typeof WebSocket === "undefined") {
        setWsStatus("offline");
        return;
      }
      try {
        const explicitWs = (import.meta.env.VITE_WS_URL || "").trim();
        let wsUrl = "";
        if (explicitWs) {
          wsUrl = explicitWs;
        } else {
          const apiEnv = (import.meta.env.VITE_API_BASE_URL || "").trim();
          if (apiEnv.startsWith("http")) {
            const urlObj = new URL(apiEnv);
            const wsProto = urlObj.protocol === "https:" ? "wss:" : "ws:";
            wsUrl = `${wsProto}//${urlObj.host}/ws/events`;
          } else {
            const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
            wsUrl = `${protocol}//${window.location.host}/ws/events`;
          }
        }
        setWsStatus("connecting");
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          setWsStatus("live");
          pingTimer = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send("ping");
            }
          }, 25000);
        };

        ws.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (payload.type === "EVENT_INGESTED" || payload.type === "SIMULATION_COMPLETED") {
              setLiveNotice(
                `${payload.trace_id} · ${payload.event_type || payload.execution_result || "updated"}`
              );
              window.dispatchEvent(new CustomEvent("traceforge:refresh"));
            } else if (payload.type === "DELTA_MARKET_UPDATE" && payload.data) {
              const sym = payload.data.symbol || "BTCUSD";
              if (payload.channel === "v2/ticker") {
                setLiveTickers((prev) => ({
                  ...prev,
                  [sym]: {
                    ...prev[sym],
                    symbol: sym,
                    mark_price: Number(payload.data.mark_price) || prev[sym]?.mark_price,
                    spot_price: Number(payload.data.spot_price) || prev[sym]?.spot_price,
                    close: Number(payload.data.close) || prev[sym]?.close,
                    best_bid: Number(payload.data.quotes?.best_bid) || prev[sym]?.best_bid,
                    best_ask: Number(payload.data.quotes?.best_ask) || prev[sym]?.best_ask,
                    received_at: payload.received_at,
                  },
                }));
              }
              window.dispatchEvent(new CustomEvent("traceforge:market", { detail: payload }));
            }
          } catch {
            // ignore non-json frames
          }
        };

        ws.onclose = () => {
          if (pingTimer) window.clearInterval(pingTimer);
          setWsStatus("offline");
          if (!closedByUser) {
            reconnectTimer = window.setTimeout(connectWs, 4000);
          }
        };

        ws.onerror = () => {
          setWsStatus("offline");
        };
      } catch {
        setWsStatus("offline");
      }
    };

    connectWs();

    return () => {
      closedByUser = true;
      if (pingTimer) window.clearInterval(pingTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  return (
    <TraceContext.Provider
      value={{
        selectedTraceId,
        setSelectedTraceId,
        health,
        openIncidents,
        wsStatus,
        liveNotice,
        clearLiveNotice: () => setLiveNotice(null),
        liveTickers,
        offlineFallbackMode,
        setOfflineFallbackMode,
        refreshChrome,
      }}
    >
      {children}
    </TraceContext.Provider>
  );
};

export const useTraceContext = (): TraceContextValue => {
  const ctx = useContext(TraceContext);
  if (!ctx) {
    throw new Error("useTraceContext must be used inside TraceProvider");
  }
  return ctx;
};
