import React from "react";

interface StatusBadgeProps {
  value: string;
  size?: "sm" | "md";
}

const STYLE_MAP: Record<string, string> = {
  CRITICAL: "bg-[#B85436]/12 text-[#8F3A20] border-[#B85436]/40",
  ERROR: "bg-[#B85436]/12 text-[#8F3A20] border-[#B85436]/40",
  FAILED: "bg-[#B85436]/12 text-[#8F3A20] border-[#B85436]/40",
  DOUBLE_EXECUTED: "bg-[#B85436]/15 text-[#8F3A20] border-[#B85436]/50",
  DUPLICATE_EXECUTION: "bg-[#B85436]/15 text-[#8F3A20] border-[#B85436]/50",
  REJECTED_AUTH: "bg-[#B85436]/12 text-[#8F3A20] border-[#B85436]/40",
  REJECTED_RATE_LIMIT: "bg-[#B85436]/12 text-[#8F3A20] border-[#B85436]/40",
  REJECTED_EXCHANGE: "bg-[#B85436]/12 text-[#8F3A20] border-[#B85436]/40",
  OPEN_INCIDENT: "bg-[#B85436]/12 text-[#8F3A20] border-[#B85436]/40",
  HIGH: "bg-[#B85436]/12 text-[#8F3A20] border-[#B85436]/40",
  AUTH: "bg-[#B85436]/12 text-[#8F3A20] border-[#B85436]/40",
  EXCHANGE: "bg-[#B85436]/12 text-[#8F3A20] border-[#B85436]/40",
  DISCONNECTED: "bg-[#B85436]/12 text-[#8F3A20] border-[#B85436]/40",
  OFFLINE: "bg-[#B85436]/12 text-[#8F3A20] border-[#B85436]/40",

  WARNING: "bg-[#C27D1A]/12 text-[#7C4E0D] border-[#C27D1A]/40",
  MEDIUM: "bg-[#C27D1A]/12 text-[#7C4E0D] border-[#C27D1A]/40",
  DELAYED: "bg-[#C27D1A]/12 text-[#7C4E0D] border-[#C27D1A]/40",
  DELAYED_ACK: "bg-[#C27D1A]/12 text-[#7C4E0D] border-[#C27D1A]/40",
  PARTIAL_FILL: "bg-[#C27D1A]/12 text-[#7C4E0D] border-[#C27D1A]/40",
  SLIPPAGE_ANOMALY: "bg-[#C27D1A]/12 text-[#7C4E0D] border-[#C27D1A]/40",
  LIQUIDITY: "bg-[#C27D1A]/12 text-[#7C4E0D] border-[#C27D1A]/40",
  NETWORK: "bg-[#C27D1A]/12 text-[#7C4E0D] border-[#C27D1A]/40",
  DUPLICATE: "bg-[#C27D1A]/12 text-[#7C4E0D] border-[#C27D1A]/40",
  PENDING_REVIEW: "bg-[#C27D1A]/12 text-[#7C4E0D] border-[#C27D1A]/40",
  OPEN: "bg-[#C27D1A]/12 text-[#7C4E0D] border-[#C27D1A]/40",
  STALE: "bg-[#C27D1A]/12 text-[#7C4E0D] border-[#C27D1A]/40",

  SUCCESS: "bg-[#243D32]/10 text-[#172B23] border-[#243D32]/30",
  CONNECTED: "bg-[#243D32]/10 text-[#172B23] border-[#243D32]/30",
  HEALTHY: "bg-[#243D32]/10 text-[#172B23] border-[#243D32]/30",
  LIVE: "bg-[#D8F36A]/55 text-[#172B23] border-[#243D32]/30",
  NO_INCIDENT: "bg-[#243D32]/10 text-[#172B23] border-[#243D32]/30",
  APPROVED: "bg-[#243D32]/10 text-[#172B23] border-[#243D32]/30",
  CLOSED: "bg-[#243D32]/10 text-[#172B23] border-[#243D32]/30",
  DEDUPLICATED: "bg-[#D8F36A]/45 text-[#172B23] border-[#243D32]/30",

  INVESTIGATED: "bg-[#E8DFCD] text-[#243D32] border-[#C9BEA7]",
  ACTIVE: "bg-[#D8F36A]/45 text-[#172B23] border-[#243D32]/30",
  IN_PROGRESS: "bg-[#E8DFCD] text-[#243D32] border-[#C9BEA7]",
  ACKNOWLEDGED: "bg-[#E8DFCD] text-[#243D32] border-[#C9BEA7]",
  LOW: "bg-[#F4F1E8] text-[#68766D] border-[#D9DCD2]",
  DISMISSED: "bg-[#F4F1E8] text-[#68766D] border-[#D9DCD2]",
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ value, size = "sm" }) => {
  const key = (value || "UNKNOWN").toUpperCase();
  const cls =
    STYLE_MAP[key] || "bg-[#F4F1E8] text-[#68766D] border-[#D9DCD2]";
  const pad = size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs";

  return (
    <span
      className={`inline-flex items-center rounded border font-mono font-medium tracking-wide uppercase whitespace-nowrap ${pad} ${cls}`}
    >
      {(value || "UNKNOWN").replace(/_/g, " ")}
    </span>
  );
};
