import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useToastStore } from "@/store/useToastStore";

const DISMISS_MS = 3000;

export function ToastHost() {
  const toast = useToastStore((s) => s.toast);
  const dismiss = useToastStore((s) => s.dismiss);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    if (!toast) {
      setEntered(false);
      return;
    }
    const show = requestAnimationFrame(() => setEntered(true));
    const hide = window.setTimeout(() => {
      setEntered(false);
      window.setTimeout(() => dismiss(), 300);
    }, DISMISS_MS);
    return () => {
      cancelAnimationFrame(show);
      window.clearTimeout(hide);
    };
  }, [toast?.id, dismiss]);

  if (typeof document === "undefined" || !toast) return null;

  return createPortal(
    <div
      className={`pointer-events-none fixed top-4 right-4 z-[100] max-w-[min(100vw-2rem,20rem)] transition-all duration-300 ease-out ${
        entered ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="pointer-events-auto rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-zinc-200 shadow-xl">
        {toast.message}
      </div>
    </div>,
    document.body,
  );
}
