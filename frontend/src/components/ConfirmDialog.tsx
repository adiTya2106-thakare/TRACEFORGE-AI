import React from "react";
import { AlertTriangle, X } from "lucide-react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  danger = true,
  busy = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-lg border border-[#263449] bg-[#111B2D] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`rounded-md p-2 ${
                danger ? "bg-[#F05252]/15 text-[#F05252]" : "bg-[#39BDF8]/15 text-[#39BDF8]"
              }`}
            >
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h3 className="text-base font-semibold text-[#F1F5F9]">{title}</h3>
          </div>
          <button
            onClick={onCancel}
            className="rounded p-1 text-[#94A3B8] hover:bg-[#172338] hover:text-[#F1F5F9]"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#94A3B8]">{description}</p>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            onClick={onCancel}
            disabled={busy}
            className="rounded-md border border-[#263449] bg-[#172338] px-3.5 py-1.5 text-sm font-medium text-[#F1F5F9] hover:border-[#39BDF8]/40 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={busy}
            className={`rounded-md px-3.5 py-1.5 text-sm font-medium text-white disabled:opacity-50 ${
              danger
                ? "bg-[#F05252] hover:bg-[#dc3c3c]"
                : "bg-[#39BDF8] text-[#080D18] hover:bg-[#22a9e3]"
            }`}
          >
            {busy ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
