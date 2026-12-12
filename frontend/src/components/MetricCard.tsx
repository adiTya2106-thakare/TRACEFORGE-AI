import React from "react";
import type { LucideIcon } from "lucide-react";

interface MetricCardProps {
  label: string;
  value: number | string;
  subtext?: string;
  icon: LucideIcon;
  tone?: "default" | "cyan" | "critical" | "warning" | "success" | "violet" | "forest" | "copper" | "lime";
  onClick?: () => void;
}

const VALUE_CLASS: Record<string, string> = {
  default: "text-[#172B23]",
  forest: "text-[#243D32]",
  cyan: "text-[#243D32]",
  critical: "text-[#B85436]",
  copper: "text-[#B85436]",
  warning: "text-[#8F5A10]",
  success: "text-[#243D32]",
  violet: "text-[#172B23]",
  lime: "text-[#172B23]",
};

const ICON_BG: Record<string, string> = {
  default: "bg-[#F4F1E8] text-[#243D32] border border-[#D9DCD2]",
  forest: "bg-[#243D32] text-[#D8F36A]",
  cyan: "bg-[#E8DFCD] text-[#243D32]",
  critical: "bg-[#B85436]/12 text-[#B85436]",
  copper: "bg-[#B85436]/12 text-[#B85436]",
  warning: "bg-[#C27D1A]/12 text-[#8F5A10]",
  success: "bg-[#D8F36A]/55 text-[#172B23]",
  violet: "bg-[#E8DFCD] text-[#172B23]",
  lime: "bg-[#D8F36A] text-[#172B23]",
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
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`w-full text-left rounded-xl border border-[#D9DCD2] bg-white p-4 transition-all ${
        onClick
          ? "cursor-pointer hover:border-[#243D32] hover:bg-[#FCFBF8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#243D32]"
          : "cursor-default"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#68766D]">
          {label}
        </span>
        <div className={`rounded-lg p-1.5 ${ICON_BG[tone] || ICON_BG.default}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div
        className={`mt-3 font-display text-3xl font-bold tracking-tight tabular-nums ${
          VALUE_CLASS[tone] || VALUE_CLASS.default
        }`}
      >
        {value}
      </div>
      {subtext && <p className="mt-1.5 text-xs text-[#68766D]">{subtext}</p>}
    </button>
  );
};
