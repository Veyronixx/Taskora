import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAppStore } from "@/store/useAppStore";
import type { Category } from "@/types";
import { GlassSelect } from "@/components/ui/GlassSelect";
import { findDuplicateCategory } from "@/lib/finance/categoryName";

const rootClass = "fixed inset-0 z-[60] flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4";
const backdropClass = "absolute inset-0 bg-black/70";
const panelClass =
  "relative z-[60] w-full max-w-sm max-h-[92dvh] overflow-y-auto rounded-2xl border border-white/10 bg-[#141b1e] p-6 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]";
const fieldClass =
  "mt-1.5 w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-zinc-100 transition-all duration-200 ease-in-out focus:border-[#6f9bd8]/40 focus:outline-none focus:ring-1 focus:ring-[#6f9bd8]/40";
const primaryBtn =
  "inline-flex w-full items-center justify-center rounded-xl border border-[#e8e4d8] bg-[#e8e4d8] px-4 py-2.5 text-sm font-semibold text-[#0d1113] transition-colors duration-150 hover:bg-[#f4f1ea] active:bg-[#d4cfc2] disabled:opacity-50";

const TYPE_OPTIONS: { value: Category["type"]; label: string }[] = [
  { value: "expense", label: "Pengeluaran" },
  { value: "income", label: "Pemasukan" },
];

interface AddCategoryModalProps {
  open: boolean;
  onClose: () => void;
  defaultType: Category["type"];
  onCreated?: (id: string) => void;
}

export function AddCategoryModal({ open, onClose, defaultType, onCreated }: AddCategoryModalProps) {
  const addCategory = useAppStore((s) => s.addCategory);
  const categories = useAppStore((s) => s.categories);
  const [name, setName] = useState("");
  const [type, setType] = useState<Category["type"]>(defaultType);

  useEffect(() => {
    if (open) {
      setName("");
      setType(defaultType);
    }
  }, [open, defaultType]);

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

  const duplicate = findDuplicateCategory(categories, name, type);

  const submit = () => {
    if (duplicate || !name.trim()) return;
    const id = addCategory(name, type);
    if (id) {
      onCreated?.(id);
      onClose();
    }
  };

  const useExisting = () => {
    if (!duplicate) return;
    onCreated?.(duplicate.id);
    onClose();
  };

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className={rootClass} role="presentation">
      <div className={backdropClass} aria-hidden onMouseDown={close} />
      <div
        className={panelClass}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-cat-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id="add-cat-title" className="text-lg font-semibold text-zinc-100">
          Kategori baru
        </h2>
        <div className="mt-6 space-y-4">
          <label className="block text-sm text-zinc-400">
            Nama
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submit();
              }}
              className={`${fieldClass} ${duplicate ? "border-[#e0a65d]/60 focus:border-[#e0a65d]/70 focus:ring-[#e0a65d]/40" : ""}`}
              placeholder="mis. Kesehatan"
              autoComplete="off"
              aria-invalid={duplicate ? true : undefined}
              aria-describedby={duplicate ? "add-cat-dup" : undefined}
            />
          </label>
          <label className="block text-sm text-zinc-400">
            Jenis
            <GlassSelect value={type} onChange={setType} options={TYPE_OPTIONS} aria-label="Jenis kategori" />
          </label>
          {duplicate ? (
            <div id="add-cat-dup" role="status" className="rounded-xl border border-[#e0a65d]/30 bg-[#e0a65d]/10 px-3.5 py-3 text-sm text-[#f1cfa3]">
              <p>
                <span className="font-semibold">“{duplicate.name}”</span> sudah ada sebagai kategori {type === "income" ? "pemasukan" : "pengeluaran"}.
              </p>
              {onCreated ? (
                <button type="button" className="mt-2 font-semibold text-[#f6e2c4] underline decoration-[#f1cfa3]/40 underline-offset-4 hover:decoration-[#f6e2c4]" onClick={useExisting}>
                  Pakai “{duplicate.name}” saja
                </button>
              ) : null}
            </div>
          ) : null}
          <button type="button" className={primaryBtn} onClick={submit} disabled={!!duplicate || !name.trim()}>
            Tambah kategori
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
