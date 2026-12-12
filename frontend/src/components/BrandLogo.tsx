import React from "react";

interface BrandLogoProps {
  variant?: "dark" | "light";
  showTagline?: boolean;
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = "light",
  showTagline = false,
  compact = false,
}) => {
  const wordColor = variant === "dark" ? "text-[#172B23]" : "text-[#F4F1E8]";
  const subColor = variant === "dark" ? "text-[#68766D]" : "text-[#9EB2A7]";

  return (
    <div className="flex items-center gap-3 select-none">
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#172B23] border border-[#345446] shadow-sm">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Main verified execution trace spine */}
          <path
            d="M4 12H10L13.5 7.5H20"
            stroke="#D8F36A"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Branching anomaly / duplicate fork */}
          <path
            d="M10 12L13.5 16.5H19"
            stroke="#B85436"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Trace nodes */}
          <circle cx="4" cy="12" r="2" fill="#F4F1E8" />
          <circle cx="10" cy="12" r="2.1" fill="#D8F36A" />
          <circle cx="19.5" cy="7.5" r="2" fill="#D8F36A" />
          <circle cx="19" cy="16.5" r="2" fill="#B85436" />
        </svg>
      </div>
      {!compact && (
        <div className="min-w-0">
          <div className={`font-display text-base font-bold tracking-tight ${wordColor}`}>
            TRACEFORGE <span className="text-[#B85436] font-semibold">AI</span>
          </div>
          {showTagline && (
            <div className={`font-mono text-[10px] uppercase tracking-[0.16em] ${subColor}`}>
              Forensic Intelligence Studio
            </div>
          )}
        </div>
      )}
    </div>
  );
};
