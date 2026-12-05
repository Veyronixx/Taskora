import { useEffect, useId, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { formatIdrTyping } from "@/lib/finance/format";

export const fieldClass =
  "mt-1.5 w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-[#6f9bd8]/50 focus:outline-none focus:ring-1 focus:ring-[#6f9bd8]/40";
export const labelClass = "block text-sm text-zinc-400";

/** Bottom sheet on phones, centred dialog on larger screens; submits on Enter. */
export function Sheet({
  open,
  title,
  onClose,
  onSubmit,
  submitLabel,
  canSubmit = true,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  submitLabel: string;
  canSubmit?: boolean;
  children: ReactNode;
}) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4" role="presentation">
      <div className="absolute inset-0 bg-black/70" aria-hidden onMouseDown={onClose} />
      <form
        className="relative z-50 max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#141b1e] p-6 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          if (canSubmit) onSubmit();
        }}
      >
        <h2 id={titleId} className="text-lg font-semibold text-zinc-100">
          {title}
        </h2>
        <div className="mt-5 space-y-4">{children}</div>
        <div className="mt-6 flex gap-2">
          <button type="button" className="flex-1 rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium text-zinc-300 hover:bg-white/[0.06]" onClick={onClose}>
            Batal
          </button>
          <button type="submit" disabled={!canSubmit} className="flex-1 rounded-xl bg-[#e8e4d8] px-4 py-2.5 text-sm font-semibold text-[#0d1113] hover:bg-[#f4f1ea] disabled:opacity-40">
            {submitLabel}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}

export function MoneyInput({ value, onChange, label = "Nominal", autoFocus }: { value: string; onChange: (v: string) => void; label?: string; autoFocus?: boolean }) {
  return (
    <label className={labelClass}>
      {label}
      <span className="relative mt-1.5 block">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-zinc-500">Rp</span>
        <input
          inputMode="numeric"
          autoComplete="off"
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(formatIdrTyping(e.target.value))}
          placeholder="0"
          className="w-full rounded-xl border border-white/10 bg-white/5 py-2.5 pl-11 pr-3 text-lg font-semibold tabular-nums text-zinc-50 placeholder:text-zinc-600 focus:border-[#6f9bd8]/50 focus:outline-none focus:ring-1 focus:ring-[#6f9bd8]/40"
        />
      </span>
    </label>
  );
}
