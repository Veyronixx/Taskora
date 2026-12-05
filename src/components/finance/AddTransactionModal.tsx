import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { todayString } from "@/lib/date";
import { formatIdrTyping, parseIdrInput } from "@/lib/finance/format";
import type { Transaction } from "@/types";
import { GlassSelect } from "@/components/ui/GlassSelect";
import { useAppStore } from "@/store/useAppStore";
import { showToast } from "@/store/useToastStore";
import { AddCategoryModal } from "@/components/finance/AddCategoryModal";

const rootClass = "fixed inset-0 z-50 flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4";
const backdropClass = "absolute inset-0 bg-black/70";
const panelClass =
  "relative z-50 w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl border border-white/10 bg-[#141b1e] p-6 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]";
const fieldClass =
  "mt-1.5 w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-zinc-100 transition-all duration-200 ease-in-out focus:border-[#6f9bd8]/40 focus:outline-none focus:ring-1 focus:ring-[#6f9bd8]/40";
const primaryBtn =
  "inline-flex w-full items-center justify-center rounded-xl border border-[#e8e4d8] bg-[#e8e4d8] px-4 py-2.5 text-sm font-semibold text-[#0d1113] transition-colors duration-150 hover:bg-[#f4f1ea] active:bg-[#d4cfc2] disabled:opacity-50";
const ghostBtn =
  "mt-2 inline-flex w-full items-center justify-center rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-400 transition-all duration-200 ease-in-out hover:border-white/15 hover:bg-white/10 hover:text-zinc-200";

type Kind = Transaction["type"] | "transfer";

const KINDS: { value: Kind; label: string }[] = [
  { value: "expense", label: "Keluar" },
  { value: "income", label: "Masuk" },
  { value: "transfer", label: "Transfer" },
];

interface AddTransactionModalProps {
  open: boolean;
  onClose: () => void;
  /** Entry to edit; for a transfer leg, the whole transfer is edited. */
  editing?: Transaction | null;
}

export function AddTransactionModal({ open, onClose, editing }: AddTransactionModalProps) {
  const accounts = useAppStore((s) => s.accounts);
  const categories = useAppStore((s) => s.categories);
  const transactions = useAppStore((s) => s.transactions);
  const addTransaction = useAppStore((s) => s.addTransaction);
  const updateTransaction = useAppStore((s) => s.updateTransaction);
  const saveTransfer = useAppStore((s) => s.saveTransfer);

  const [kind, setKind] = useState<Kind>("expense");
  const [amount, setAmount] = useState("");
  const [title, setTitle] = useState("");
  const [accountId, setAccountId] = useState("");
  const [toId, setToId] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(todayString());
  const [catModal, setCatModal] = useState(false);

  // Reset only when the modal opens (not on every account/transaction change while it is open).
  useEffect(() => {
    if (!open) return;
    const s = useAppStore.getState();
    if (editing?.transferId) {
      const legs = s.transactions.filter((t) => t.transferId === editing.transferId);
      setKind("transfer");
      setAccountId(legs.find((t) => t.type === "expense")?.accountId ?? "");
      setToId(legs.find((t) => t.type === "income")?.accountId ?? "");
      setTitle("");
      setCategoryId("");
    } else if (editing) {
      setKind(editing.type);
      setAccountId(editing.accountId);
      setToId("");
      setTitle(editing.title);
      setCategoryId(editing.categoryId ?? "");
    } else {
      setKind("expense");
      setAccountId(s.accounts[0]?.id ?? "");
      setToId(s.accounts[1]?.id ?? "");
      setTitle("");
      setCategoryId("");
    }
    setAmount(editing ? formatIdrTyping(String(editing.amount)) : "");
    setNote(editing?.note ?? "");
    setDate(editing?.date ?? todayString());
  }, [open, editing]);

  const isTransfer = kind === "transfer";
  const lockedKind = Boolean(editing); // switching between a transfer and a plain entry while editing is a delete + re-add

  const categoryOptions = useMemo(() => {
    if (isTransfer) return [];
    // Most-used categories first, so the usual pick is on top.
    const uses = new Map<string, number>();
    for (const t of transactions) if (t.categoryId) uses.set(t.categoryId, (uses.get(t.categoryId) ?? 0) + 1);
    const filtered = categories
      .filter((c) => c.type === kind)
      .sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0) || a.name.localeCompare(b.name));
    return [{ value: "" as string, label: "— Tanpa kategori —" }, ...filtered.map((c) => ({ value: c.id, label: c.name }))];
  }, [categories, transactions, kind, isTransfer]);

  useEffect(() => {
    if (!categoryId) return;
    const c = categories.find((x) => x.id === categoryId);
    if (!c || c.type !== kind) setCategoryId("");
  }, [kind, categoryId, categories]);

  const accountOptions = useMemo(() => accounts.map((a) => ({ value: a.id, label: a.name })), [accounts]);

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

  const n = parseIdrInput(amount);
  const amountOk = Number.isFinite(n) && n > 0;
  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const sameAccount = isTransfer && accountId === toId;
  const canSave = amountOk && dateOk && accounts.some((a) => a.id === accountId) && (!isTransfer || (toId && !sameAccount));

  const submit = () => {
    if (!canSave) return;
    if (isTransfer) {
      saveTransfer({ fromId: accountId, toId, amount: n, date, note }, editing?.transferId);
      showToast(editing ? "Transfer diperbarui" : "Transfer tercatat", "success");
      close();
      return;
    }
    const catName = categories.find((c) => c.id === categoryId)?.name;
    const entry = {
      type: kind as Transaction["type"],
      amount: n,
      // Title is optional: fall back to the category, then the type.
      title: title.trim() || catName || (kind === "income" ? "Pemasukan" : "Pengeluaran"),
      accountId,
      categoryId: categoryId || undefined,
      note: note.trim() || undefined,
      date,
    };
    if (editing) {
      updateTransaction(editing.id, entry);
      showToast("Transaksi diperbarui", "success");
    } else {
      addTransaction(entry);
    }
    close();
  };

  if (!open || typeof document === "undefined") return null;

  const heading = editing ? (isTransfer ? "Ubah transfer" : "Ubah transaksi") : "Catat transaksi";

  const modal = (
    <div className={rootClass} role="presentation">
      <div className={backdropClass} aria-hidden onMouseDown={close} />
      <form
        className={panelClass}
        role="dialog"
        aria-modal="true"
        aria-labelledby="finance-modal-title"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="finance-modal-title" className="text-lg font-semibold text-zinc-100">
            {heading}
          </h2>
          <button
            type="button"
            className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-xs text-zinc-400 transition-colors hover:bg-white/10 hover:text-zinc-200"
            onClick={close}
          >
            Esc
          </button>
        </div>

        {lockedKind ? null : (
          <div className="mt-5 grid grid-cols-3 rounded-xl border border-white/10 bg-[#0a0e10] p-1" role="group" aria-label="Jenis transaksi">
            {KINDS.map((k) => (
              <button
                key={k.value}
                type="button"
                aria-pressed={kind === k.value}
                disabled={k.value === "transfer" && accounts.length < 2}
                title={k.value === "transfer" && accounts.length < 2 ? "Butuh dua akun" : undefined}
                className={`rounded-lg py-2 text-sm font-semibold transition-colors disabled:opacity-35 ${
                  kind === k.value ? "bg-[#e8e4d8] text-[#0d1113]" : "text-zinc-400 hover:text-zinc-100"
                }`}
                onClick={() => setKind(k.value)}
              >
                {k.label}
              </button>
            ))}
          </div>
        )}

        <div className="mt-5 space-y-4">
          <label className="block text-sm text-zinc-400">
            Nominal
            <span className="relative mt-1.5 block">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-zinc-500">Rp</span>
              <input
                type="text"
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(formatIdrTyping(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-white/5 py-3 pl-12 pr-4 text-2xl font-bold tabular-nums text-zinc-50 focus:border-[#6f9bd8]/40 focus:outline-none focus:ring-1 focus:ring-[#6f9bd8]/40"
                placeholder="0"
                autoComplete="off"
                autoFocus={!editing}
              />
            </span>
          </label>

          {isTransfer ? (
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm text-zinc-400">
                Dari
                <GlassSelect value={accountId} onChange={setAccountId} options={accountOptions} aria-label="Dari akun" />
              </label>
              <label className="block text-sm text-zinc-400">
                Ke
                <GlassSelect value={toId} onChange={setToId} options={accountOptions} aria-label="Ke akun" />
              </label>
              {sameAccount ? <p className="col-span-2 text-xs text-amber-300/90">Pilih dua akun yang berbeda.</p> : null}
              <p className="col-span-2 text-xs leading-relaxed text-zinc-500">
                Memindahkan uang antar akunmu sendiri. Saldo keduanya berubah, tapi tidak dihitung sebagai pemasukan atau pengeluaran.
              </p>
            </div>
          ) : (
            <>
              <label className="block text-sm text-zinc-400">
                Akun
                {accountOptions.length === 0 ? (
                  <p className="mt-2 text-xs text-amber-400/90">Tambah akun dulu di Cashflow.</p>
                ) : (
                  <GlassSelect value={accountId} onChange={setAccountId} options={accountOptions} aria-label="Akun" />
                )}
              </label>
              <div>
                <label className="block text-sm text-zinc-400">
                  Kategori
                  <GlassSelect value={categoryId} onChange={setCategoryId} options={categoryOptions} aria-label="Kategori" />
                </label>
                <button type="button" className={ghostBtn} onClick={() => setCatModal(true)}>
                  + Kategori baru
                </button>
              </div>
              <label className="block text-sm text-zinc-400">
                Judul <span className="text-zinc-600">(opsional, otomatis pakai nama kategori)</span>
                <input value={title} onChange={(e) => setTitle(e.target.value)} className={fieldClass} placeholder="mis. Gaji, Belanja" />
              </label>
            </>
          )}

          <label className="block text-sm text-zinc-400">
            Catatan <span className="text-zinc-600">(opsional)</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} className={fieldClass} placeholder="Buat apa?" />
          </label>
          <label className="block text-sm text-zinc-400">
            Tanggal
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} />
          </label>
          <button type="submit" className={primaryBtn} disabled={!canSave}>
            {editing ? "Simpan perubahan" : isTransfer ? "Catat transfer" : "Catat"}
          </button>
        </div>
      </form>
      {isTransfer ? null : (
        <AddCategoryModal
          open={catModal}
          onClose={() => setCatModal(false)}
          defaultType={kind as Transaction["type"]}
          onCreated={(id) => setCategoryId(id)}
        />
      )}
    </div>
  );

  return createPortal(modal, document.body);
}
