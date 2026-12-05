import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAppStore } from "@/store/useAppStore";
import { formatIdrTyping, parseIdrInput } from "@/lib/finance/format";
import { showToast } from "@/store/useToastStore";

/** Monthly limit per expense category; empty means no limit. */
export function BudgetModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const categories = useAppStore((s) => s.categories);
  const setCategoryBudget = useAppStore((s) => s.setCategoryBudget);
  const expense = categories.filter((c) => c.type === "expense");
  const [draft, setDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    const cats = useAppStore.getState().categories;
    setDraft(Object.fromEntries(cats.filter((c) => c.type === "expense").map((c) => [c.id, c.budget ? formatIdrTyping(String(c.budget)) : ""])));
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

  const save = () => {
    for (const c of expense) {
      const v = parseIdrInput(draft[c.id] ?? "");
      setCategoryBudget(c.id, Number.isFinite(v) && v > 0 ? v : undefined);
    }
    showToast("Anggaran tersimpan", "success");
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4" role="presentation">
      <div className="absolute inset-0 bg-black/70" aria-hidden onMouseDown={onClose} />
      <form
        className="relative z-50 flex max-h-[92dvh] w-full max-w-md flex-col rounded-2xl border border-white/10 bg-[#141b1e] shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="budget-title"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="p-6 pb-3">
          <h2 id="budget-title" className="text-lg font-semibold text-zinc-100">Anggaran bulanan</h2>
          <p className="mt-1 text-sm text-zinc-500">Atur batas per kategori. Kosongkan kalau tanpa batas. Bar jadi kuning di 80% dan merah kalau lewat batas.</p>
        </div>
        <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto px-6">
          {expense.length === 0 ? <li className="text-sm text-zinc-500">Belum ada kategori pengeluaran.</li> : null}
          {expense.map((c) => (
            <li key={c.id}>
              <label className="flex items-center justify-between gap-3 text-sm text-zinc-300">
                <span className="min-w-0 truncate">{c.name}</span>
                <span className="relative w-40 shrink-0">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-zinc-500">Rp</span>
                  <input
                    inputMode="numeric"
                    value={draft[c.id] ?? ""}
                    onChange={(e) => setDraft((d) => ({ ...d, [c.id]: formatIdrTyping(e.target.value) }))}
                    placeholder="Tanpa batas"
                    className="w-full rounded-lg border border-white/10 bg-white/5 py-2 pl-9 pr-3 text-right text-sm tabular-nums text-zinc-100 placeholder:text-zinc-600 focus:border-[#6f9bd8]/50 focus:outline-none"
                  />
                </span>
              </label>
            </li>
          ))}
        </ul>
        <div className="flex gap-2 p-6 pt-4">
          <button type="button" className="flex-1 rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium text-zinc-300 hover:bg-white/[0.06]" onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="flex-1 rounded-xl bg-[#e8e4d8] px-4 py-2.5 text-sm font-semibold text-[#0d1113] hover:bg-[#f4f1ea]">
            Simpan
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
