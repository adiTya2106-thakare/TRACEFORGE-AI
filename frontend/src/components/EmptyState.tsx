import React from "react";
import { AlertCircle, Database } from "lucide-react";

export const LoadingState: React.FC<{ message?: string }> = ({
  message = "Loading execution telemetry...",
}) => (
  <div className="rounded-xl border border-[#D9DCD2] bg-white p-8">
    <div className="animate-pulse space-y-4">
      <div className="flex items-center gap-3">
        <div className="h-5 w-5 rounded-full bg-[#243D32]/20" />
        <div className="h-4 w-48 rounded bg-[#E8DFCD]" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="h-20 rounded-lg bg-[#F4F1E8]" />
        <div className="h-20 rounded-lg bg-[#F4F1E8]" />
        <div className="h-20 rounded-lg bg-[#F4F1E8]" />
      </div>
      <p className="font-mono text-xs text-[#68766D]">{message}</p>
    </div>
  </div>
);

export const ErrorState: React.FC<{
  message: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-[#B85436]/40 bg-white px-6 py-12 text-center">
    <div className="rounded-xl bg-[#B85436]/12 p-3 text-[#B85436]">
      <AlertCircle className="h-7 w-7" />
    </div>
    <h3 className="mt-3 font-display text-base font-semibold text-[#172B23]">
      Unable to Load Telemetry
    </h3>
    <p className="mt-1 max-w-md text-sm text-[#68766D]">{message}</p>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 rounded-lg border border-[#243D32] bg-[#243D32] px-4 py-2 text-sm font-medium text-[#D8F36A] hover:bg-[#172B23]"
      >
        Retry Request
      </button>
    )}
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D9DCD2] bg-white/80 px-6 py-14 text-center">
    <div className="rounded-xl bg-[#E8DFCD] p-3 text-[#243D32]">
      <Database className="h-7 w-7" />
    </div>
    <h3 className="mt-3 font-display text-base font-semibold text-[#172B23]">{title}</h3>
    <p className="mt-1 max-w-md text-sm text-[#68766D]">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-4 rounded-lg bg-[#243D32] px-4 py-2 text-sm font-semibold text-[#D8F36A] hover:bg-[#172B23]"
      >
        {actionLabel}
      </button>
    )}
  </div>
);
