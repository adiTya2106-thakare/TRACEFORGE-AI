import React from "react";
import { AlertCircle, Database, Loader2 } from "lucide-react";

export const LoadingState: React.FC<{ message?: string }> = ({
  message = "Loading execution telemetry...",
}) => (
  <div className="flex flex-col items-center justify-center rounded-lg border border-[#263449] bg-[#111B2D] py-16 text-center">
    <Loader2 className="h-7 w-7 animate-spin text-[#39BDF8]" />
    <p className="mt-3 text-sm text-[#94A3B8]">{message}</p>
  </div>
);

export const ErrorState: React.FC<{
  message: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <div className="flex flex-col items-center justify-center rounded-lg border border-[#F05252]/40 bg-[#111B2D] px-6 py-12 text-center">
    <AlertCircle className="h-8 w-8 text-[#F05252]" />
    <h3 className="mt-3 text-base font-semibold text-[#F1F5F9]">Unable to Load Data</h3>
    <p className="mt-1 max-w-md text-sm text-[#94A3B8]">{message}</p>
    {onRetry && (
      <button
        onClick={onRetry}
        className="mt-4 rounded-md border border-[#263449] bg-[#172338] px-4 py-1.5 text-sm font-medium text-[#39BDF8] hover:border-[#39BDF8]/50"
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
  <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#263449] bg-[#111B2D]/60 px-6 py-14 text-center">
    <Database className="h-8 w-8 text-[#94A3B8]" />
    <h3 className="mt-3 text-base font-semibold text-[#F1F5F9]">{title}</h3>
    <p className="mt-1 max-w-md text-sm text-[#94A3B8]">{description}</p>
    {actionLabel && onAction && (
      <button
        onClick={onAction}
        className="mt-4 rounded-md bg-[#39BDF8] px-4 py-2 text-sm font-semibold text-[#080D18] hover:bg-[#5ecbfa]"
      >
        {actionLabel}
      </button>
    )}
  </div>
);
