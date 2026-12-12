import React from "react";

interface StatusBadgeProps {
  value: string;
  size?: "sm" | "md";
}

const STYLE_MAP: Record<string, string> = {
  CRITICAL: "bg-[#F05252]/15 text-[#F05252] border-[#F05252]/40",
  ERROR: "bg-[#F05252]/15 text-[#F05252] border-[#F05252]/40",
  FAILED: "bg-[#F05252]/15 text-[#F05252] border-[#F05252]/40",
  DOUBLE_EXECUTED: "bg-[#F05252]/15 text-[#F05252] border-[#F05252]/40",
  DUPLICATE_EXECUTION: "bg-[#F05252]/15 text-[#F05252] border-[#F05252]/40",
  REJECTED_AUTH: "bg-[#F05252]/15 text-[#F05252] border-[#F05252]/40",
  REJECTED_RATE_LIMIT: "bg-[#F05252]/15 text-[#F05252] border-[#F05252]/40",
  REJECTED_EXCHANGE: "bg-[#F05252]/15 text-[#F05252] border-[#F05252]/40",
  OPEN_INCIDENT: "bg-[#F05252]/15 text-[#F05252] border-[#F05252]/40",
  HIGH: "bg-[#F05252]/15 text-[#F05252] border-[#F05252]/40",
  AUTH: "bg-[#F05252]/15 text-[#F05252] border-[#F05252]/40",
  EXCHANGE: "bg-[#F05252]/15 text-[#F05252] border-[#F05252]/40",

  WARNING: "bg-[#F5B942]/15 text-[#F5B942] border-[#F5B942]/40",
  MEDIUM: "bg-[#F5B942]/15 text-[#F5B942] border-[#F5B942]/40",
  DELAYED: "bg-[#F5B942]/15 text-[#F5B942] border-[#F5B942]/40",
  DELAYED_ACK: "bg-[#F5B942]/15 text-[#F5B942] border-[#F5B942]/40",
  PARTIAL_FILL: "bg-[#F5B942]/15 text-[#F5B942] border-[#F5B942]/40",
  LIQUIDITY: "bg-[#F5B942]/15 text-[#F5B942] border-[#F5B942]/40",
  NETWORK: "bg-[#F5B942]/15 text-[#F5B942] border-[#F5B942]/40",
  DUPLICATE: "bg-[#F5B942]/15 text-[#F5B942] border-[#F5B942]/40",
  PENDING_REVIEW: "bg-[#F5B942]/15 text-[#F5B942] border-[#F5B942]/40",
  OPEN: "bg-[#F5B942]/15 text-[#F5B942] border-[#F5B942]/40",

  SUCCESS: "bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40",
  HEALTHY: "bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40",
  NO_INCIDENT: "bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40",
  APPROVED: "bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40",
  CLOSED: "bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40",
  DEDUPLICATED: "bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40",

  INVESTIGATED: "bg-[#39BDF8]/15 text-[#39BDF8] border-[#39BDF8]/40",
  ACTIVE: "bg-[#39BDF8]/15 text-[#39BDF8] border-[#39BDF8]/40",
  IN_PROGRESS: "bg-[#39BDF8]/15 text-[#39BDF8] border-[#39BDF8]/40",
  ACKNOWLEDGED: "bg-[#39BDF8]/15 text-[#39BDF8] border-[#39BDF8]/40",
  LOW: "bg-[#94A3B8]/15 text-[#94A3B8] border-[#263449]",
  DISMISSED: "bg-[#94A3B8]/15 text-[#94A3B8] border-[#263449]",
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ value, size = "sm" }) => {
  const key = (value || "UNKNOWN").toUpperCase();
  const cls =
    STYLE_MAP[key] || "bg-[#172338] text-[#94A3B8] border-[#263449]";
  const pad = size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs";

  return (
    <span
      className={`inline-flex items-center rounded border font-mono font-medium tracking-wide uppercase whitespace-nowrap ${pad} ${cls}`}
    >
      {value.replace(/_/g, " ")}
    </span>
  );
};
