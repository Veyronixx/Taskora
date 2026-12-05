import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { getUserEmail } from "@/lib/client/userEmail";
import { useStoreHydration } from "@/hooks/useStoreHydration";
import { useRates } from "@/hooks/useRates";
import { useAppStore } from "@/store/useAppStore";
import { showToast } from "@/store/useToastStore";
import { ToastHost } from "@/components/ui/ToastHost";
import { formatIdr } from "@/lib/finance/format";
import { buildTotalAssetSeries, filterTransactionsInRange, type TimePreset } from "@/lib/finance/timeRange";
import { formatLocalDate } from "@/lib/date";
import type { Category, Transaction } from "@/types";
import { AddTransactionModal } from "@/components/finance/AddTransactionModal";
import { AddAccountModal } from "@/components/finance/AddAccountModal";
import { BudgetModal } from "@/components/finance/BudgetModal";

const primaryBtn =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#e8e4d8] px-4 py-2.5 text-sm font-semibold text-[#0d1113] transition-colors duration-150 hover:bg-[#f4f1ea] active:bg-[#d4cfc2] disabled:pointer-events-none disabled:opacity-40";
const ghostBtn =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-white/10 px-3.5 py-2.5 text-sm font-medium text-zinc-300 transition-colors duration-150 hover:bg-white/[0.06] hover:text-zinc-100";
const segWrap = "inline-flex rounded-lg border border-white/10 bg-[#0a0e10] p-0.5";
const segBtn = "rounded-md px-3 py-2 text-xs sm:py-1.5 font-semibold tabular-nums transition-colors duration-150";
const segOn = "bg-[#e8e4d8] text-[#0d1113]";
const segOff = "text-zinc-400 hover:text-zinc-100";

const IN = "text-[#5cb98a]";
const OUT = "text-[#e0675d]";

import { denomHue } from "@/lib/finance/hues";
import { billsTotal, needsReview } from "@/lib/finance/plan";

const FinanceAssetChartLazy = lazy(() =>
  import("./FinanceAssetChart").then((m) => ({ default: m.FinanceAssetChart })),
);

const TIME_PRESETS: { value: TimePreset; label: string }[] = [
  { value: 7, label: "7H" },
  { value: 30, label: "30H" },
  { value: 90, label: "90H" },
  { value: 180, label: "180H" },
];

const PAGE = 40;

type ResetKind = "transactions" | "accounts" | "all";

type FinanceConfirmModal =
  | { type: "reset"; kind: ResetKind }
  | { type: "account"; id: string }
  | { type: "transaction"; id: string };

function txCategoryLabel(t: Transaction, categories: Category[]): string | undefined {
  if (t.categoryId) {
    const c = categories.find((x) => x.id === t.categoryId);
    if (c) return c.name;
  }
  return t.category;
}

function dayLabel(ymd: string, today: string, yesterday: string): string {
  if (ymd === today) return "Hari ini";
  if (ymd === yesterday) return "Kemarin";
  const d = new Date(ymd + "T12:00:00");
  if (Number.isNaN(d.getTime())) return ymd;
  return d.toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
}

function signed(n: number): string {
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${formatIdr(Math.abs(n))}`;
}

function ConfirmModal({
  open,
  title,
  children,
  confirmLabel,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open || typeof document === "undefined") return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4" role="presentation">
      <div className="absolute inset-0 bg-black/70" aria-hidden onMouseDown={onClose} />
      <div
        className="relative z-[101] w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl border border-white/10 bg-[#141b1e] p-6 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="text-lg font-semibold text-zinc-100">
          {title}
        </h2>
        <div className="mt-3 text-sm leading-relaxed text-zinc-400">{children}</div>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className={ghostBtn} onClick={onClose}>
            Batal
          </button>
          <button
            type="button"
            className="inline-flex items-center justify-center rounded-xl border border-red-500/30 bg-red-500/15 px-4 py-2.5 text-sm font-medium text-red-300 transition-colors hover:border-red-500/50 hover:bg-red-500/25"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

const Icon = ({ d, className = "h-4 w-4" }: { d: string; className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

export function FinanceDashboard() {
  const gid = useId().replace(/:/g, "");
  const dataMenuRef = useRef<HTMLDivElement>(null);
  const ready = useStoreHydration();
  const transactions = useAppStore((s) => s.transactions);
  const accounts = useAppStore((s) => s.accounts);
  const categories = useAppStore((s) => s.categories);
  const plan = useAppStore((s) => s.plan);
  const rates = useRates();
  const deleteTransaction = useAppStore((s) => s.deleteTransaction);
  const deleteAccount = useAppStore((s) => s.deleteAccount);
  const clearTransactionsOnly = useAppStore((s) => s.clearTransactionsOnly);
  const resetAccountsToDefault = useAppStore((s) => s.resetAccountsToDefault);
  const resetAllFinanceData = useAppStore((s) => s.resetAllFinanceData);

  const [modalOpen, setModalOpen] = useState(false);
  const [accountModal, setAccountModal] = useState(false);
  const [timePreset, setTimePreset] = useState<TimePreset>(30);
  const [accountFilter, setAccountFilter] = useState<string | "all">("all");
  const [dataMenuOpen, setDataMenuOpen] = useState(false);
  const [modal, setModal] = useState<FinanceConfirmModal | null>(null);
  const [txTypeFilter, setTxTypeFilter] = useState<"all" | "income" | "expense" | "transfer">("all");
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [tidyOnly, setTidyOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    if (!dataMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (dataMenuRef.current && !dataMenuRef.current.contains(e.target as Node)) {
        setDataMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [dataMenuOpen]);

  useEffect(() => {
    if (accountFilter === "all") return;
    if (!accounts.some((a) => a.id === accountFilter)) {
      setAccountFilter("all");
    }
  }, [accounts, accountFilter]);

  useEffect(() => setLimit(PAGE), [accountFilter, txTypeFilter, query, timePreset]);

  function handleExportExcel() {
    const email = getUserEmail();
    if (!email) {
      showToast("Email tidak ditemukan, coba login ulang.", "error");
      return;
    }
    const now = new Date();
    const url = `/api/reports/monthly?email=${encodeURIComponent(email)}&year=${now.getFullYear()}&month=${now.getMonth() + 1}`;
    window.location.href = url;
  }

  const assetSeries = useMemo(
    () => buildTotalAssetSeries(transactions, accounts, timePreset, accountFilter),
    [transactions, accounts, timePreset, accountFilter],
  );

  const { lastTotal, delta, deltaPct } = useMemo(() => {
    const first = assetSeries[0]?.total ?? 0;
    const last = assetSeries.length > 0 ? assetSeries[assetSeries.length - 1].total : 0;
    const d = last - first;
    const pct = first !== 0 ? (d / Math.abs(first)) * 100 : d !== 0 ? null : 0;
    return { lastTotal: last, delta: d, deltaPct: pct };
  }, [assetSeries]);

  const today = formatLocalDate(new Date());
  const yesterday = formatLocalDate(new Date(Date.now() - 864e5));
  const monthPrefix = today.slice(0, 7);
  const monthName = new Date().toLocaleDateString("id-ID", { month: "long" });

  // This calendar month, scoped to the selected account.
  const month = useMemo(() => {
    const rows = transactions.filter(
      (t) => t.date.startsWith(monthPrefix) && (accountFilter === "all" || t.accountId === accountFilter),
    );
    let income = 0;
    let expense = 0;
    const byCat = new Map<string, { name: string; spent: number; budget?: number }>();
    for (const t of rows) {
      if (t.transferId) continue; // moving money between own accounts is neither income nor spending
      if (t.type === "income") income += t.amount;
      else {
        expense += t.amount;
        const c = categories.find((x) => x.id === t.categoryId);
        const key = c?.id ?? txCategoryLabel(t, categories) ?? "";
        const row = byCat.get(key) ?? { name: c?.name ?? t.category ?? "Tanpa kategori", spent: 0, budget: c?.budget };
        row.spent += t.amount;
        byCat.set(key, row);
      }
    }
    // Budgeted categories show even before any spending, so the limit is visible from day one.
    for (const c of categories) {
      if (c.type === "expense" && c.budget && !byCat.has(c.id)) byCat.set(c.id, { name: c.name, spent: 0, budget: c.budget });
    }
    const cats = [...byCat.values()].sort((a, b) => b.spent - a.spent || (b.budget ?? 0) - (a.budget ?? 0));
    const shown = cats.filter((c, i) => i < 6 || c.budget);
    return { income, expense, net: income - expense, cats: shown, more: cats.length - shown.length };
  }, [transactions, categories, accountFilter, monthPrefix]);

  const ledger = useMemo(() => {
    const q = query.trim().toLowerCase();
    // The tidy-up list ignores range and account so nothing hides from it.
    if (tidyOnly) return transactions.filter(needsReview).sort((a, b) => (a.date !== b.date ? b.date.localeCompare(a.date) : b.id.localeCompare(a.id)));
    const rows = filterTransactionsInRange(transactions, timePreset, accountFilter)
      // With all accounts shown, a transfer is one row (its outgoing leg) instead of two.
      .filter((t) => !(t.transferId && accountFilter === "all" && t.type === "income"))
      .filter((t) => (txTypeFilter === "all" ? true : txTypeFilter === "transfer" ? Boolean(t.transferId) : !t.transferId && t.type === txTypeFilter))
      .filter((t) => {
        if (!q) return true;
        const hay = `${t.title} ${t.note ?? ""} ${txCategoryLabel(t, categories) ?? ""}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => (a.date !== b.date ? b.date.localeCompare(a.date) : b.id.localeCompare(a.id)));
    return rows;
  }, [transactions, timePreset, accountFilter, txTypeFilter, query, categories, tidyOnly]);
  const tidyCount = useMemo(() => transactions.filter(needsReview).length, [transactions]);
  useEffect(() => {
    if (tidyOnly && tidyCount === 0) {
      setTidyOnly(false);
      showToast("Semua sudah rapi", "success");
    }
  }, [tidyOnly, tidyCount]);

  const days = useMemo(() => {
    const out: { date: string; net: number; rows: Transaction[] }[] = [];
    for (const t of ledger.slice(0, limit)) {
      let g = out[out.length - 1];
      if (!g || g.date !== t.date) {
        g = { date: t.date, net: 0, rows: [] };
        out.push(g);
      }
      g.rows.push(t);
      if (!(t.transferId && accountFilter === "all")) g.net += t.type === "income" ? t.amount : -t.amount;
    }
    return out;
  }, [ledger, limit, accountFilter]);

  const runModalConfirm = () => {
    if (!modal) return;
    if (modal.type === "reset") {
      if (modal.kind === "transactions") clearTransactionsOnly();
      else if (modal.kind === "accounts") resetAccountsToDefault();
      else if (modal.kind === "all") resetAllFinanceData();
    } else if (modal.type === "account") {
      const ok = deleteAccount(modal.id);
      showToast(ok ? "Akun dihapus" : "Gagal menghapus akun", ok ? "success" : "error");
    } else if (modal.type === "transaction") {
      deleteTransaction(modal.id);
      showToast("Transaksi dihapus", "success");
    }
  };

  const openResetConfirm = (kind: ResetKind) => {
    setModal({ type: "reset", kind });
    setDataMenuOpen(false);
  };

  if (!ready) {
    return (
      <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Memuat">
        <div className="h-10 w-48 rounded-lg bg-white/5" />
        <div className="h-64 rounded-2xl bg-white/[0.04]" />
        <div className="flex gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 w-60 shrink-0 rounded-2xl bg-white/[0.04]" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-white/[0.04]" />
      </div>
    );
  }

  const selected = accounts.find((a) => a.id === accountFilter);
  const maxCat = Math.max(1, ...month.cats.map((c) => c.spent));
  const unpaidBills = plan.bills.filter((b) => b.paidMonth !== monthPrefix);

  return (
    <div className="space-y-8 md:space-y-10">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-none tracking-tight text-zinc-50 [font-stretch:112%] md:text-4xl">Cashflow</h1>
          <p className="mt-2 text-sm text-zinc-500">
            {selected ? (
              <>
                Menampilkan <span className="text-zinc-200">{selected.name}</span> ·{" "}
                <button type="button" className="text-[#b5cdf0] underline decoration-white/20 underline-offset-4 hover:decoration-[#b5cdf0]" onClick={() => setAccountFilter("all")}>
                  tampilkan semua akun
                </button>
              </>
            ) : (
              <>{accounts.length} akun · transaksi dari Shortcut masuk ke sini otomatis</>
            )}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" className={ghostBtn} onClick={handleExportExcel} title={`Unduh laporan ${monthName} (Excel)`}>
            <Icon d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14" />
            <span className="hidden sm:inline">Excel</span>
          </button>
          <div className="relative" ref={dataMenuRef}>
            <button type="button" className={ghostBtn} aria-expanded={dataMenuOpen} aria-label="Aksi data lainnya" onClick={() => setDataMenuOpen((o) => !o)}>
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" />
              </svg>
            </button>
            {dataMenuOpen ? (
              <div className="absolute right-0 top-[calc(100%+0.5rem)] z-30 min-w-[220px] rounded-xl border border-white/10 bg-[#141b1e] p-1 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.8)]">
                <button type="button" className="w-full rounded-lg px-3 py-2.5 text-left text-sm text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-100" onClick={() => openResetConfirm("transactions")}>
                  Hapus semua transaksi
                </button>
                <button type="button" className="w-full rounded-lg px-3 py-2.5 text-left text-sm text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-100" onClick={() => openResetConfirm("accounts")}>
                  Reset akun
                </button>
                <button type="button" className="w-full rounded-lg px-3 py-2.5 text-left text-sm text-red-300/90 hover:bg-red-500/10" onClick={() => openResetConfirm("all")}>
                  Reset semua data
                </button>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className={`${primaryBtn} hidden lg:inline-flex`}
            disabled={accounts.length === 0}
            title={accounts.length === 0 ? "Tambah akun dulu" : undefined}
            onClick={() => setModalOpen(true)}
          >
            <Icon d="M12 5v14M5 12h14" />
            Catat
          </button>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-8">
        {/* Balance + chart */}
        <section className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-[#11171a] p-5 [container-type:inline-size] sm:p-7" aria-label="Total aset">
          <span className="guilloche" aria-hidden />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm text-zinc-400">{selected ? selected.name : "Total aset"}</p>
              <p className="mt-1 whitespace-nowrap text-[clamp(1.75rem,10cqw,3.625rem)] font-bold leading-[1.05] tracking-[-0.03em] text-zinc-50 tabular-nums [font-stretch:108%]">
                {formatIdr(lastTotal)}
              </p>
              {assetSeries.length > 1 ? (
                <p className="mt-2 text-sm tabular-nums">
                  <span className={delta > 0 ? IN : delta < 0 ? OUT : "text-zinc-500"}>{signed(delta)}</span>
                  {deltaPct !== null && deltaPct !== 0 ? (
                    <span className="ml-1.5 text-zinc-500">({deltaPct >= 0 ? "+" : ""}{deltaPct.toFixed(1)}%)</span>
                  ) : null}
                  <span className="ml-1.5 text-zinc-500">dalam {timePreset} hari</span>
                </p>
              ) : null}
            </div>
            <div className={segWrap} role="group" aria-label="Rentang">
              {TIME_PRESETS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  aria-pressed={timePreset === p.value}
                  className={`${segBtn} ${timePreset === p.value ? segOn : segOff}`}
                  onClick={() => setTimePreset(p.value)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="relative mt-6 h-[200px] w-full min-w-0 sm:h-[240px]">
            {assetSeries.length === 0 ? (
              <p className="flex h-full items-center justify-center text-sm text-zinc-500">Tidak ada pergerakan di rentang ini</p>
            ) : (
              <Suspense fallback={<div className="h-full w-full animate-pulse rounded-xl bg-white/5" />}>
                <FinanceAssetChartLazy gid={gid} assetSeries={assetSeries} timePreset={timePreset} />
              </Suspense>
            )}
          </div>
        </section>

        {/* This month */}
        <section className="rounded-3xl border border-white/[0.08] bg-[#0a0e10] p-5 sm:p-6" aria-labelledby="month-h">
          <h2 id="month-h" className="text-base font-semibold text-zinc-100">{monthName}</h2>
          <dl className="mt-4 grid grid-cols-3 gap-3 xl:grid-cols-1 xl:gap-0 xl:divide-y xl:divide-white/[0.06]">
            {[
              { k: "Masuk", v: month.income, c: IN, s: "+" },
              { k: "Keluar", v: month.expense, c: OUT, s: "−" },
              { k: "Bersih", v: month.net, c: month.net >= 0 ? "text-zinc-50" : OUT, s: "" },
            ].map((r) => (
              <div key={r.k} className="xl:flex xl:items-baseline xl:justify-between xl:py-2.5">
                <dt className="text-xs text-zinc-500 xl:text-sm">{r.k}</dt>
                <dd className={`mt-1 text-sm font-semibold tabular-nums sm:text-base xl:mt-0 ${r.c}`}>
                  {r.s ? `${r.s}${formatIdr(r.v)}` : signed(r.v)}
                </dd>
              </div>
            ))}
          </dl>
          {unpaidBills.length > 0 ? (
            <a href="/plan" className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] px-3 py-2.5 text-sm hover:bg-white/[0.03]">
              <span className="text-zinc-400">
                Tagihan belum dibayar <span className="text-zinc-600">· {unpaidBills.length}</span>
              </span>
              <span className="font-semibold tabular-nums text-zinc-100">{formatIdr(billsTotal(unpaidBills, rates).idr)}
                {billsTotal(unpaidBills, rates).unknown.length ? <span className="ml-1 text-xs font-normal text-zinc-500">+ {billsTotal(unpaidBills, rates).unknown.join(" + ")}</span> : null}</span>
            </a>
          ) : null}
          <div className="mt-6 flex items-baseline justify-between gap-3">
            <h3 className="text-sm font-medium text-zinc-300">Ke mana uangnya</h3>
            <button type="button" className="hit relative text-xs text-[#b5cdf0] underline decoration-white/20 underline-offset-4 hover:decoration-[#b5cdf0]" onClick={() => setBudgetOpen(true)}>
              Anggaran
            </button>
          </div>
          {month.cats.length === 0 ? (
            <p className="mt-2 text-sm text-zinc-500">Belum ada pengeluaran bulan ini.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {month.cats.map((c) => {
                const over = c.budget ? c.spent > c.budget : false;
                const pct = c.budget ? (c.spent / c.budget) * 100 : (c.spent / maxCat) * 100;
                return (
                  <li key={c.name}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="truncate text-zinc-300">{c.name}</span>
                      <span className="shrink-0 tabular-nums text-zinc-400">
                        <span className={over ? OUT : undefined}>{formatIdr(c.spent)}</span>
                        {c.budget ? <span className="text-zinc-600"> / {formatIdr(c.budget)}</span> : null}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-white/[0.05]">
                      <div
                        className={`h-full rounded-full ${c.budget ? (over ? "bg-[#e0675d]" : pct >= 80 ? "bg-[#d9a54a]" : "bg-[#5cb98a]/80") : "bg-[#e0675d]/80"}`}
                        style={{ width: `${Math.min(100, Math.max(c.spent ? 2 : 0, pct))}%` }}
                      />
                    </div>
                    {over && c.budget ? <p className={`mt-1 text-xs ${OUT}`}>{formatIdr(c.spent - c.budget)} lewat anggaran</p> : null}
                  </li>
                );
              })}
              {month.more > 0 ? <li className="text-xs text-zinc-500">+{month.more} kategori lain</li> : null}
            </ul>
          )}
        </section>
      </div>

      {/* Wallet: accounts as banknotes; tapping one scopes the whole page */}
      <section aria-labelledby="wallet-h">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="wallet-h" className="text-base font-semibold text-zinc-100">Dompet</h2>
          <p className="text-xs text-zinc-500">Ketuk untuk memfilter</p>
        </div>
        <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 xl:grid-cols-3">
          {accounts.map((a, i) => {
            const on = accountFilter === a.id;
            return (
              <div key={a.id} className="group relative w-[78%] shrink-0 snap-start sm:w-[46%] md:w-auto">
                <button
                  type="button"
                  aria-pressed={on}
                  className={`note flex w-full flex-col justify-between p-4 text-left ${accountFilter !== "all" && !on ? "note-dim" : ""}`}
                  style={{ ["--hue" as string]: denomHue(i) }}
                  onClick={() => setAccountFilter(on ? "all" : a.id)}
                >
                  <span className="relative flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold uppercase tracking-[0.08em] text-zinc-100/90">{a.name}</span>
                  </span>
                  <span className="relative text-xl font-bold tabular-nums tracking-tight text-zinc-50 [font-stretch:108%] sm:text-2xl">
                    {formatIdr(a.balance)}
                  </span>
                </button>
                <button
                  type="button"
                  className="hit absolute right-2 top-2 rounded-md p-1.5 text-zinc-100/60 opacity-100 transition-opacity hover:bg-black/30 hover:text-zinc-50 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100"
                  aria-label={`Hapus akun ${a.name}`}
                  onClick={() => setModal({ type: "account", id: a.id })}
                >
                  <Icon d="M6 7h12M10 7V5h4v2M8 7l1 12h6l1-12" className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            className="flex aspect-[2.15/1] w-[78%] shrink-0 snap-start flex-col items-center justify-center gap-1.5 rounded-[14px] border border-dashed border-white/15 text-sm text-zinc-400 transition-colors hover:border-white/30 hover:text-zinc-100 sm:w-[46%] md:w-auto"
            onClick={() => setAccountModal(true)}
          >
            <Icon d="M12 5v14M5 12h14" className="h-5 w-5" />
            Tambah akun
          </button>
        </div>
      </section>

      {/* Ledger */}
      <section aria-labelledby="ledger-h">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="ledger-h" className="text-base font-semibold text-zinc-100">
            Riwayat <span className="ml-1 text-sm font-normal tabular-nums text-zinc-500">{ledger.length}</span>
          </h2>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <label className="relative min-w-0 flex-1 sm:w-56 sm:flex-none">
              <span className="sr-only">Cari transaksi</span>
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500">
                <Icon d="M21 21l-4.35-4.35M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z" />
              </span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari transaksi"
                className="w-full rounded-lg border border-white/10 bg-[#0a0e10] py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#6f9bd8]/60 focus:outline-none"
              />
            </label>
            <div className={segWrap} role="group" aria-label="Jenis">
              {(["all", "income", "expense", "transfer"] as const).map((v) => (
                <button key={v} type="button" aria-pressed={txTypeFilter === v} className={`${segBtn} ${txTypeFilter === v ? segOn : segOff}`} onClick={() => setTxTypeFilter(v)}>
                  {v === "all" ? "Semua" : v === "income" ? "Masuk" : v === "expense" ? "Keluar" : "Pindah"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {tidyCount > 0 ? (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d9a54a]/25 bg-[#d9a54a]/[0.07] px-4 py-3">
            <p className="text-sm text-zinc-200">
              {tidyOnly ? (
                <>Ketuk transaksi untuk menambah kategori, atau catatan kalau judulnya masih bawaan.</>
              ) : (
                <>
                  <span className="font-semibold text-[#e7c27d]">{tidyCount}</span> transaksi perlu kategori atau catatan
                </>
              )}
            </p>
            <button type="button" className="rounded-lg border border-[#d9a54a]/40 px-3 py-1.5 text-xs font-semibold text-[#e7c27d] hover:bg-[#d9a54a]/10" onClick={() => setTidyOnly((v) => !v)}>
              {tidyOnly ? "Tampilkan semua" : "Rapikan"}
            </button>
          </div>
        ) : null}
        {days.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 px-6 py-14 text-center">
            <p className="text-sm font-medium text-zinc-200">{transactions.length === 0 ? "Belum ada transaksi" : "Tidak ada yang cocok"}</p>
            <p className="mt-1 text-sm text-zinc-500">
              {transactions.length === 0
                ? "Tambahkan di sini, atau biarkan Shortcut myBCA yang mengisi."
                : `Coba rentang yang lebih panjang dari ${timePreset} hari, atau kosongkan pencarian.`}
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11171a]">
            {days.map((g) => (
              <div key={g.date}>
                <div className="sticky top-[49px] z-10 flex items-baseline justify-between border-b border-white/[0.06] bg-[#0f1518]/95 px-4 py-2 backdrop-blur lg:top-0 sm:px-5">
                  <span className="text-xs font-semibold uppercase tracking-[0.08em] text-zinc-400">{dayLabel(g.date, today, yesterday)}</span>
                  <span className={`text-xs font-semibold tabular-nums ${g.net >= 0 ? IN : OUT}`}>{signed(g.net)}</span>
                </div>
                <ul className="divide-y divide-white/[0.05]">
                  {g.rows.map((t) => {
                    const accIdx = accounts.findIndex((a) => a.id === t.accountId);
                    const acc = accounts[accIdx];
                    const cat = txCategoryLabel(t, categories);
                    const income = t.type === "income";
                    const move = Boolean(t.transferId);
                    const pair = move ? transactions.find((x) => x.transferId === t.transferId && x.id !== t.id) : undefined;
                    const pairAcc = accounts.find((a) => a.id === pair?.accountId);
                    const meta = move
                      ? accountFilter === "all"
                        ? `${acc?.name ?? "?"} → ${pairAcc?.name ?? "?"}`
                        : income ? `Dari ${pairAcc?.name ?? "?"}` : `Ke ${pairAcc?.name ?? "?"}`
                      : [cat, acc?.name].filter(Boolean).join(" · ");
                    return (
                      <li key={t.id} className="group flex items-center gap-1 pr-2 transition-colors hover:bg-white/[0.03] sm:pr-3">
                        <button
                          type="button"
                          className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left sm:pl-5"
                          aria-label={`Ubah ${t.title}`}
                          onClick={() => setEditing(t)}
                        >
                          <span
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold uppercase"
                            style={{ backgroundColor: move ? "rgba(111,155,216,0.18)" : `${denomHue(accIdx)}2e`, color: "#e8e4d8" }}
                            aria-hidden
                          >
                            {move ? <Icon d="M7 7h11l-3-3M17 17H6l3 3" className="h-4 w-4" /> : (cat ?? t.title).slice(0, 1)}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-medium text-zinc-100">{move && accountFilter === "all" ? "Transfer" : t.title}</span>
                              {needsReview(t) ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#d9a54a]" title="Perlu kategori atau catatan" aria-label="Perlu dirapikan" /> : null}
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-zinc-500">
                              {meta}
                              {t.note ? <span className="text-zinc-600"> · {t.note}</span> : null}
                            </span>
                          </span>
                          <span className={`shrink-0 text-sm font-semibold tabular-nums ${move ? "text-zinc-400" : income ? IN : "text-zinc-100"}`}>
                            {move && accountFilter === "all" ? "" : income ? "+" : "−"}
                            {formatIdr(t.amount)}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="hit relative shrink-0 rounded-md p-1.5 text-zinc-500 transition-opacity hover:bg-white/[0.06] hover:text-red-300 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100"
                          aria-label={`Hapus ${t.title}`}
                          onClick={() => setModal({ type: "transaction", id: t.id })}
                        >
                          <Icon d="M6 7h12M10 7V5h4v2M8 7l1 12h6l1-12" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            {ledger.length > limit ? (
              <button type="button" className="w-full border-t border-white/[0.06] py-3 text-sm font-medium text-zinc-300 hover:bg-white/[0.03]" onClick={() => setLimit((l) => l + PAGE)}>
                Tampilkan {Math.min(PAGE, ledger.length - limit)} lagi
              </button>
            ) : null}
          </div>
        )}
      </section>

      {/* Phone: thumb-reach add button above the tab bar; portaled so the page's entrance transform can't pin it */}
      {createPortal(<button
        type="button"
        className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-[#e8e4d8] text-[#0d1113] shadow-[0_12px_28px_-8px_rgba(0,0,0,0.8)] transition-transform active:scale-95 disabled:opacity-40 lg:hidden"
        aria-label="Catat transaksi"
        disabled={accounts.length === 0}
        onClick={() => setModalOpen(true)}
      >
        <Icon d="M12 5v14M5 12h14" className="h-6 w-6" />
      </button>, document.body)}

      <AddTransactionModal
        open={modalOpen || editing !== null}
        editing={editing}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
      />
      <BudgetModal open={budgetOpen} onClose={() => setBudgetOpen(false)} />
      <AddAccountModal open={accountModal} onClose={() => setAccountModal(false)} />
      <ConfirmModal
        open={modal !== null}
        title={modal?.type === "account" ? "Hapus akun" : modal?.type === "transaction" ? "Hapus transaksi" : "Konfirmasi"}
        confirmLabel={modal?.type === "reset" ? "Lanjutkan" : "Hapus"}
        onClose={() => setModal(null)}
        onConfirm={runModalConfirm}
      >
        {modal?.type === "account" ? (
          <>
            <p>Hapus akun ini beserta semua transaksinya?</p>
            <p className="mt-2 text-zinc-500">Tidak bisa dibatalkan.</p>
          </>
        ) : modal?.type === "transaction" ? (
          <>
            <p>
              {transactions.find((t) => t.id === modal.id)?.transferId
                ? "Hapus transfer ini? Kedua sisinya (keluar dari satu akun, masuk ke akun lain) ikut terhapus."
                : "Hapus transaksi ini?"}
            </p>
            <p className="mt-2 text-zinc-500">Tidak bisa dibatalkan.</p>
          </>
        ) : (
          <p>Yakin? Tidak bisa dibatalkan.</p>
        )}
      </ConfirmModal>
      <ToastHost />
    </div>
  );
}
