import React from "react";

interface EvidenceBadgeProps {
  label: string;
}

export const EvidenceBadge: React.FC<EvidenceBadgeProps> = ({ label }) => {
  const upper = label.toUpperCase();
  let cls = "bg-[#172338] text-[#94A3B8] border-[#263449]";

  if (upper === "OBSERVED FACT") {
    cls = "bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40";
  } else if (upper === "RULE-BASED FINDING") {
    cls = "bg-[#39BDF8]/15 text-[#39BDF8] border-[#39BDF8]/40";
  } else if (upper === "AI-GENERATED EXPLANATION") {
    cls = "bg-[#8B7CFF]/15 text-[#8B7CFF] border-[#8B7CFF]/40";
  } else if (upper === "SIMULATED COUNTERFACTUAL") {
    cls = "bg-[#F5B942]/15 text-[#F5B942] border-[#F5B942]/40";
  }

  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${cls}`}
    >
      {label}
    </span>
  );
};
