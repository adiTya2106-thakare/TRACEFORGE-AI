import React from "react";

interface EvidenceBadgeProps {
  label: string;
}

export const EvidenceBadge: React.FC<EvidenceBadgeProps> = ({ label }) => {
  const upper = label.toUpperCase();
  let cls = "bg-[#F4F1E8] text-[#68766D] border-[#D9DCD2]";

  if (upper === "OBSERVED FACT") {
    cls = "bg-[#243D32] text-[#F4F1E8] border-[#172B23]";
  } else if (upper === "RULE-BASED FINDING") {
    cls = "bg-[#E8DFCD] text-[#172B23] border-[#C8BCA5]";
  } else if (upper === "AI-GENERATED EXPLANATION") {
    cls = "bg-[#D8F36A]/65 text-[#172B23] border-[#243D32]/30";
  } else if (upper === "SIMULATED COUNTERFACTUAL") {
    cls = "bg-[#B85436]/12 text-[#8F3A20] border-[#B85436]/40";
  }

  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${cls}`}
    >
      {label}
    </span>
  );
};
