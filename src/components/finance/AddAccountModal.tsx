import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAppStore } from "@/store/useAppStore";

const rootClass = "fixed inset-0 z-[60] flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4";
const backdropClass = "absolute inset-0 bg-black/70";
const panelClass =
  "relative z-[60] w-full max-w-sm max-h-[92dvh] overflow-y-auto rounded-2xl border border-white/10 bg-[#141b1e] p-6 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]";
const fieldClass =
  "mt-1.5 w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-zinc-100 transition-all duration-200 ease-in-out focus:border-[#6f9bd8]/40 focus:outline-none focus:ring-1 focus:ring-[#6f9bd8]/40";
const primaryBtn =
  "inline-flex w-full items-center justify-center rounded-xl border border-[#e8e4d8] bg-[#e8e4d8] px-4 py-2.5 text-sm font-semibold text-[#0d1113] transition-colors duration-150 hover:bg-[#f4f1ea] active:bg-[#d4cfc2] disabled:opacity-50";

interface AddAccountModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (id: string) => void;
}

export function AddAccountModal({ open, onClose, onCreated }: AddAccountModalProps) {
  const addAccount = useAppStore((s) => s.addAccount);
  const [name, setName] = useState("");

  useEffect(() => {
    if (open) setName("");
  }, [open]);

  const close = useCallback(() => onClose(), [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  useEffect(() => {
    if (!open || typeof document === "undefined") return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const submit = () => {
    const id = addAccount(name);
    if (id) {
      onCreated?.(id);
      onClose();
    }
  };

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className={rootClass} role="presentation">
      <div className={backdropClass} aria-hidden onMouseDown={close} />
      <div
        className={panelClass}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-acc-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id="add-acc-title" className="text-lg font-semibold text-zinc-100">
          Akun baru
        </h2>
        <p className="mt-1 text-xs text-zinc-500">Bank, tunai, e-wallet, dan lain-lain.</p>
        <div className="mt-6 space-y-4">
          <label className="block text-sm text-zinc-400">
            Nama
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={fieldClass}
              placeholder="mis. BCA, OVO"
              autoComplete="off"
            />
          </label>
          <button type="button" className={primaryBtn} onClick={submit}>
            Tambah akun
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
