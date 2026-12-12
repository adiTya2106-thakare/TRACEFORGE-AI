import React from "react";
import type { LucideIcon } from "lucide-react";

interface MetricCardProps {
  label: string;
  value: number | string;
  subtext?: string;
  icon: LucideIcon;
  tone?: "default" | "cyan" | "critical" | "warning" | "success" | "violet";
  onClick?: () => void;
}

const TONE_MAP = {
  default: "text-[#F1F5F9]",
  cyan: "text-[#39BDF8]",
  critical: "text-[#F05252]",
  warning: "text-[#F5B942]",
  success: "text-[#22C55E]",
  violet: "text-[#8B7CFF]",
};

const ICON_BG_MAP = {
  default: "bg-[#172338] text-[#94A3B8]",
  cyan: "bg-[#39BDF8]/10 text-[#39BDF8]",
  critical: "bg-[#F05252]/10 text-[#F05252]",
  warning: "bg-[#F5B942]/10 text-[#F5B942]",
  success: "bg-[#22C55E]/10 text-[#22C55E]",
  violet: "bg-[#8B7CFF]/10 text-[#8B7CFF]",
};

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  subtext,
  icon: Icon,
  tone = "default",
  onClick,
}) => {
  return (
    <div
      onClick={onClick}
      className={`rounded-lg border border-[#263449] bg-[#111B2D] p-4 transition-colors ${
        onClick ? "cursor-pointer hover:border-[#39BDF8]/50 hover:bg-[#172338]/70" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-[#94A3B8]">
          {label}
        </span>
        <div className={`rounded-md p-1.5 ${ICON_BG_MAP[tone]}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div className={`mt-2.5 text-2xl font-semibold tabular-nums ${TONE_MAP[tone]}`}>
        {value}
      </div>
      {subtext && <p className="mt-1 text-xs text-[#94A3B8]">{subtext}</p>}
    </div>
  );
};
