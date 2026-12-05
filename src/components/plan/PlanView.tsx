import { useMemo, useState, type ReactNode } from "react";
import { useStoreHydration } from "@/hooks/useStoreHydration";
import { useRates } from "@/hooks/useRates";
import { useAppStore } from "@/store/useAppStore";
import { showToast } from "@/store/useToastStore";
import { notifyBillPaid } from "@/lib/client/financeNotify";
import { ToastHost } from "@/components/ui/ToastHost";
import { GlassSelect } from "@/components/ui/GlassSelect";
import { Sheet, MoneyInput, fieldClass, labelClass } from "@/components/ui/Sheet";
import { BudgetModal } from "@/components/finance/BudgetModal";
import { formatIdr, formatIdrTyping, parseIdrInput } from "@/lib/finance/format";
import { billDueDate, billIdr, billsTotal, formatBillAmount, parseDecimal } from "@/lib/finance/plan";
import { todayString } from "@/lib/date";
import type { Bill, BillCurrency, Debt, Goal } from "@/types";

const IN = "text-[#5cb98a]";
const OUT = "text-[#e0675d]";
const panel = "rounded-3xl border border-white/[0.08] bg-[#11171a] p-5 sm:p-6";
const smallBtn = "rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-zinc-100";
const addBtn = "inline-flex items-center gap-1.5 rounded-lg bg-[#e8e4d8] px-3 py-1.5 text-xs font-semibold text-[#0d1113] hover:bg-[#f4f1ea]";
const uid = () => crypto.randomUUID();

function shortDate(ymd: string): string {
  const d = new Date(ymd + "T12:00:00");
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
}

function monthsUntil(from: string, to: string): number {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return Math.max(1, (ty - fy) * 12 + (tm - fm));
}

function Section({ id, title, aside, action, children }: { id: string; title: string; aside?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className={panel} aria-labelledby={id}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id={id} className="text-base font-semibold text-zinc-100">{title}</h2>
          {aside ? <p className="mt-0.5 text-xs text-zinc-500">{aside}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="py-2 text-sm leading-relaxed text-zinc-500">{children}</p>;
}

const Bar = ({ pct, color }: { pct: number; color: string }) => (
  <div className="mt-2 h-1.5 rounded-full bg-white/[0.05]">
    <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(100, Math.max(pct > 0 ? 2 : 0, pct))}%` }} />
  </div>
);

export function PlanView() {
  const ready = useStoreHydration();
  const plan = useAppStore((s) => s.plan);
  const accounts = useAppStore((s) => s.accounts);
  const categories = useAppStore((s) => s.categories);
  const transactions = useAppStore((s) => s.transactions);
  const updatePlan = useAppStore((s) => s.updatePlan);
  const addTransaction = useAppStore((s) => s.addTransaction);
  const rates = useRates();

  const today = todayString();
  const ym = today.slice(0, 7);

  const [budgetOpen, setBudgetOpen] = useState(false);
  // savedCurrency: the currency the bill had before editing, so a changed currency drops the old Rupiah estimate.
  const [billForm, setBillForm] = useState<(Partial<Bill> & { amountText?: string; savedCurrency?: BillCurrency }) | null>(null);
  const [goalForm, setGoalForm] = useState<Partial<Goal> & { targetText?: string; savedText?: string } | null>(null);
  const [debtForm, setDebtForm] = useState<Partial<Debt> & { amountText?: string; accountId?: string } | null>(null);
  const [settle, setSettle] = useState<{ debt: Debt; accountId: string } | null>(null);
  const [showSettled, setShowSettled] = useState(false);

  const accountOptions = useMemo(() => accounts.map((a) => ({ value: a.id, label: a.name })), [accounts]);
  const expenseCats = useMemo(() => categories.filter((c) => c.type === "expense"), [categories]);

  const spentByCat = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of transactions) {
      if (t.type !== "expense" || t.transferId || !t.date.startsWith(ym) || !t.categoryId) continue;
      m.set(t.categoryId, (m.get(t.categoryId) ?? 0) + t.amount);
    }
    return m;
  }, [transactions, ym]);

  if (!ready) {
    return (
      <div className="animate-pulse space-y-6">
        <div className="h-10 w-48 rounded-lg bg-white/5" />
        <div className="grid gap-6 lg:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-64 rounded-3xl bg-white/[0.04]" />
          ))}
        </div>
      </div>
    );
  }

  // ---- Bills
  const bills = [...plan.bills].sort((a, b) => billDueDate(a, ym).localeCompare(billDueDate(b, ym)));
  const unpaid = bills.filter((b) => b.paidMonth !== ym);
  const left = billsTotal(unpaid, rates);
  const billAmountOf = (f: { amountText?: string; currency?: BillCurrency }) =>
    !f.currency || f.currency === "IDR" ? parseIdrInput(f.amountText ?? "") : parseDecimal(f.amountText ?? "");

  // Only a checkmark: the payment itself is recorded by the Shortcut or by hand, so nothing is booked twice.
  const setPaid = (b: Bill, paid: boolean) => {
    updatePlan((p) => ({ ...p, bills: p.bills.map((x) => (x.id === b.id ? { ...x, paidMonth: paid ? ym : undefined } : x)) }));
    const month = new Date(`${ym}-01T12:00:00`).toLocaleDateString("id-ID", { month: "long" });
    showToast(paid ? `${b.name} lunas untuk ${month}` : `${b.name} kembali belum lunas`, "success");
    if (paid) void notifyBillPaid(useAppStore.getState().email, b.id, ym);
  };

  const saveBill = () => {
    if (!billForm) return;
    const amount = billAmountOf(billForm);
    const day = Number(billForm.day);
    const name = billForm.name?.trim();
    if (!name || !(amount > 0) || !(day >= 1 && day <= 31)) return;
    const currency = billForm.currency && billForm.currency !== "IDR" ? billForm.currency : undefined;
    const keepEstimate = (currency ?? "IDR") === (billForm.savedCurrency ?? "IDR");
    const next: Bill = { id: billForm.id ?? uid(), name, amount, currency, lastIdr: keepEstimate ? billForm.lastIdr : undefined, day, accountId: billForm.accountId || undefined, categoryId: billForm.categoryId || undefined, paidMonth: billForm.paidMonth };
    updatePlan((p) => ({ ...p, bills: billForm.id ? p.bills.map((x) => (x.id === billForm.id ? { ...x, ...next } : x)) : [...p.bills, next] }));
    setBillForm(null);
  };

  // ---- Goals
  const goalProgress = (g: Goal) => (g.accountId ? Math.max(0, accounts.find((a) => a.id === g.accountId)?.balance ?? 0) : g.saved ?? 0);

  const saveGoal = () => {
    if (!goalForm) return;
    const name = goalForm.name?.trim();
    const target = parseIdrInput(goalForm.targetText ?? "");
    if (!name || !(target > 0)) return;
    const saved = parseIdrInput(goalForm.savedText ?? "");
    const next: Goal = {
      id: goalForm.id ?? uid(),
      name,
      target,
      accountId: goalForm.accountId || undefined,
      saved: !goalForm.accountId && saved > 0 ? saved : undefined,
      deadline: goalForm.deadline || undefined,
    };
    updatePlan((p) => ({ ...p, goals: goalForm.id ? p.goals.map((x) => (x.id === goalForm.id ? next : x)) : [...p.goals, next] }));
    setGoalForm(null);
  };

  // ---- Debts
  const open = plan.debts.filter((d) => !d.settled);
  const settled = plan.debts.filter((d) => d.settled);
  const owedToMe = open.filter((d) => d.direction === "owed_to_me").reduce((s, d) => s + d.amount, 0);
  const iOwe = open.filter((d) => d.direction === "i_owe").reduce((s, d) => s + d.amount, 0);

  const saveDebt = () => {
    if (!debtForm) return;
    const person = debtForm.person?.trim();
    const amount = parseIdrInput(debtForm.amountText ?? "");
    const direction = debtForm.direction ?? "owed_to_me";
    const date = debtForm.date || today;
    if (!person || !(amount > 0)) return;
    const next: Debt = { id: debtForm.id ?? uid(), person, amount, direction, note: debtForm.note?.trim() || undefined, date, settled: debtForm.settled };
    updatePlan((p) => ({ ...p, debts: debtForm.id ? p.debts.map((x) => (x.id === debtForm.id ? next : x)) : [next, ...p.debts] }));
    // Lending money out / borrowing it in moves cash now, if the user picked an account.
    if (!debtForm.id && debtForm.accountId) {
      addTransaction({
        type: direction === "owed_to_me" ? "expense" : "income",
        amount,
        title: direction === "owed_to_me" ? `Dipinjam ${person}` : `Pinjam dari ${person}`,
        accountId: debtForm.accountId,
        note: next.note,
        date,
      });
    }
    setDebtForm(null);
  };

  const confirmSettle = () => {
    if (!settle) return;
    const { debt, accountId } = settle;
    updatePlan((p) => ({ ...p, debts: p.debts.map((x) => (x.id === debt.id ? { ...x, settled: true } : x)) }));
    if (accountId) {
      addTransaction({
        type: debt.direction === "owed_to_me" ? "income" : "expense",
        amount: debt.amount,
        title: debt.direction === "owed_to_me" ? `Pelunasan dari ${debt.person}` : `Bayar utang ke ${debt.person}`,
        accountId,
        note: debt.note,
        date: today,
      });
    }
    showToast("Ditandai lunas", "success");
    setSettle(null);
  };

  const remove = (kind: "bills" | "goals" | "debts", id: string, label: string) => {
    if (!window.confirm(`Hapus “${label}”? Transaksi yang sudah tercatat di Cashflow tetap ada.`)) return;
    updatePlan((p) => ({ ...p, [kind]: (p[kind] as { id: string }[]).filter((x) => x.id !== id) }));
  };

  const budgeted = expenseCats.filter((c) => c.budget);
  const budgetTotal = budgeted.reduce((s, c) => s + (c.budget ?? 0), 0);
  const budgetSpent = budgeted.reduce((s, c) => s + (spentByCat.get(c.id) ?? 0), 0);

  const debtRow = (d: Debt) => (
    <li key={d.id} className="flex items-center gap-3 py-3">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold uppercase ${d.direction === "owed_to_me" ? "bg-[#5cb98a]/15 text-[#5cb98a]" : "bg-[#e0675d]/15 text-[#e0675d]"}`} aria-hidden>
        {d.person.slice(0, 1)}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`truncate text-sm font-medium ${d.settled ? "text-zinc-500 line-through" : "text-zinc-100"}`}>{d.person}</p>
        <p className="truncate text-xs text-zinc-500">
          {d.direction === "owed_to_me" ? "Berutang ke kamu" : "Kamu berutang"} · {shortDate(d.date)}
          {d.note ? ` · ${d.note}` : ""}
        </p>
      </div>
      <p className={`shrink-0 text-sm font-semibold tabular-nums ${d.settled ? "text-zinc-500" : d.direction === "owed_to_me" ? IN : OUT}`}>{formatIdr(d.amount)}</p>
      {d.settled ? (
        <button type="button" className={smallBtn} onClick={() => remove("debts", d.id, d.person)} aria-label={`Hapus ${d.person}`}>
          Hapus
        </button>
      ) : (
        <button type="button" className={smallBtn} onClick={() => setSettle({ debt: d, accountId: accounts[0]?.id ?? "" })}>
          Lunasi
        </button>
      )}
    </li>
  );

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-zinc-50 [font-stretch:112%] md:text-4xl">Rencana</h1>
        <p className="mt-2 text-sm text-zinc-500">Batas belanja, tagihan bulanan, target tabungan, dan catatan utang.</p>
      </header>

      <dl className="grid grid-cols-2 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0e10] lg:grid-cols-4">
        {[
          { k: "Sisa tagihan bulan ini", v: formatIdr(left.idr), s: `${unpaid.length} belum dibayar${left.unknown.length ? ` · + ${left.unknown.join(" + ")}` : ""}` },
          { k: "Anggaran terpakai", v: budgetTotal ? `${Math.round((budgetSpent / budgetTotal) * 100)}%` : "—", s: budgetTotal ? `${formatIdr(budgetSpent)} dari ${formatIdr(budgetTotal)}` : "belum ada batas" },
          { k: "Piutang", v: formatIdr(owedToMe), s: `${open.filter((d) => d.direction === "owed_to_me").length} orang`, c: IN },
          { k: "Utang", v: formatIdr(iOwe), s: `${open.filter((d) => d.direction === "i_owe").length} orang`, c: OUT },
        ].map((x, i) => (
          <div key={x.k} className={`p-5 ${i % 2 === 1 ? "border-l border-white/[0.06]" : ""} ${i >= 2 ? "border-t border-white/[0.06] lg:border-t-0" : ""} ${i === 2 ? "lg:border-l" : ""}`}>
            <dt className="text-xs text-zinc-500">{x.k}</dt>
            <dd className={`mt-1 text-xl font-bold tabular-nums tracking-tight sm:text-2xl ${x.c ?? "text-zinc-50"}`}>{x.v}</dd>
            <dd className="mt-0.5 text-xs text-zinc-500">{x.s}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Bills */}
        <Section
          id="bills-h"
          title="Tagihan bulanan"
          aside="Telegram mengingatkan sehari sebelumnya, di jam pengingat jatuh tempo."
          action={
            <button type="button" className={addBtn} onClick={() => setBillForm({ day: Number(today.slice(8)) })}>
              + Tagihan
            </button>
          }
        >
          {bills.length === 0 ? (
            <Empty>Kos, langganan, cicilan. Tambahkan, lalu tandai lunas tiap bulan.</Empty>
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              {bills.map((b) => {
                const due = billDueDate(b, ym);
                const paid = b.paidMonth === ym;
                const late = !paid && due < today;
                return (
                  <li key={b.id} className="flex items-center gap-3 py-3">
                    <span className={`flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl border text-[10px] leading-none ${paid ? "border-white/[0.06] text-zinc-600" : late ? "border-[#e0675d]/40 text-[#e0675d]" : "border-white/10 text-zinc-300"}`}>
                      <span className="text-[15px] font-bold tabular-nums">{due.slice(8)}</span>
                      <span>{new Date(due + "T12:00:00").toLocaleDateString("id-ID", { month: "short" })}</span>
                    </span>
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setBillForm({ ...b, savedCurrency: b.currency ?? "IDR", amountText: !b.currency || b.currency === "IDR" ? formatIdrTyping(String(b.amount)) : String(b.amount) })} aria-label={`Ubah ${b.name}`}>
                      <span className={`block truncate text-sm font-medium ${paid ? "text-zinc-500" : "text-zinc-100"}`}>{b.name}</span>
                      <span className={`block text-xs ${late ? OUT : "text-zinc-500"}`}>{paid ? "Lunas bulan ini" : late ? "Telat" : `Jatuh tempo ${shortDate(due)}`}</span>
                    </button>
                    <span className="shrink-0 text-right">
                      <span className={`block text-sm font-semibold tabular-nums ${paid ? "text-zinc-500" : "text-zinc-100"}`}>{formatBillAmount(b.amount, b.currency)}</span>
                      {b.currency && b.currency !== "IDR" && billIdr(b, rates) ? <span className="block text-xs tabular-nums text-zinc-500">≈ {formatIdr(billIdr(b, rates)!)}</span> : null}
                    </span>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={paid}
                      aria-label={`${b.name} lunas bulan ini`}
                      className={`hit relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${paid ? "border-[#e8e4d8] bg-[#e8e4d8] text-[#0d1113]" : "border-white/20 text-transparent hover:border-white/40"}`}
                      onClick={() => setPaid(b, !paid)}
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        {/* Budgets */}
        <Section
          id="budgets-h"
          title={`Anggaran ${new Date().toLocaleDateString("id-ID", { month: "long" })}`}
          aside="Pengeluaran per kategori dibanding batas bulanannya."
          action={
            <button type="button" className={smallBtn} onClick={() => setBudgetOpen(true)}>
              Atur batas
            </button>
          }
        >
          {budgeted.length === 0 ? (
            <Empty>Belum ada batas. Atur untuk kategori yang mau kamu awasi.</Empty>
          ) : (
            <ul className="space-y-4">
              {budgeted.map((c) => {
                const spent = spentByCat.get(c.id) ?? 0;
                const pct = (spent / (c.budget ?? 1)) * 100;
                const over = spent > (c.budget ?? 0);
                return (
                  <li key={c.id}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="truncate text-zinc-200">{c.name}</span>
                      <span className="shrink-0 tabular-nums text-zinc-500">
                        <span className={over ? OUT : "text-zinc-300"}>{formatIdr(spent)}</span> / {formatIdr(c.budget ?? 0)}
                      </span>
                    </div>
                    <Bar pct={pct} color={over ? "bg-[#e0675d]" : pct >= 80 ? "bg-[#d9a54a]" : "bg-[#5cb98a]/80"} />
                    <p className={`mt-1 text-xs ${over ? OUT : "text-zinc-500"}`}>
                      {over ? `lewat ${formatIdr(spent - (c.budget ?? 0))}` : `sisa ${formatIdr((c.budget ?? 0) - spent)}`}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        {/* Goals */}
        <Section
          id="goals-h"
          title="Target tabungan"
          aside="Kaitkan ke akun, saldonya dihitung sebagai tabungan."
          action={
            <button type="button" className={addBtn} onClick={() => setGoalForm({})}>
              + Target
            </button>
          }
        >
          {plan.goals.length === 0 ? (
            <Empty>Laptop, dana darurat, liburan. Isi targetnya, dan tanggalnya kalau mau.</Empty>
          ) : (
            <ul className="space-y-5">
              {plan.goals.map((g) => {
                const have = goalProgress(g);
                const pct = (have / g.target) * 100;
                const left = Math.max(0, g.target - have);
                const acc = accounts.find((a) => a.id === g.accountId);
                return (
                  <li key={g.id}>
                    <button
                      type="button"
                      className="block w-full text-left"
                      onClick={() =>
                        setGoalForm({ ...g, targetText: formatIdrTyping(String(g.target)), savedText: g.saved ? formatIdrTyping(String(g.saved)) : "" })
                      }
                      aria-label={`Ubah ${g.name}`}
                    >
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-sm font-medium text-zinc-100">{g.name}</span>
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-zinc-200">{Math.min(100, Math.round(pct))}%</span>
                      </span>
                      <Bar pct={pct} color={pct >= 100 ? "bg-[#5cb98a]" : "bg-[#e8e4d8]"} />
                      <span className="mt-1.5 block text-xs text-zinc-500">
                        {formatIdr(have)} dari {formatIdr(g.target)}
                        {acc ? ` · dari ${acc.name}` : ""}
                        {pct >= 100
                          ? " · tercapai"
                          : g.deadline
                            ? g.deadline < today
                              ? ` · lewat tenggat, kurang ${formatIdr(left)}`
                              : ` · ${formatIdr(Math.ceil(left / monthsUntil(today, g.deadline)))}/bulan agar tercapai ${shortDate(g.deadline)}`
                            : ` · kurang ${formatIdr(left)}`}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        {/* Debts */}
        <Section
          id="debts-h"
          title="Utang piutang"
          aside="Uang yang kamu pinjamkan dan yang kamu pinjam."
          action={
            <button type="button" className={addBtn} onClick={() => setDebtForm({ direction: "owed_to_me", date: today })}>
              + Catatan
            </button>
          }
        >
          {open.length === 0 ? (
            <Empty>Belum ada utang piutang. Catat saat kamu meminjamkan atau meminjam.</Empty>
          ) : (
            <ul className="divide-y divide-white/[0.05]">{open.map(debtRow)}</ul>
          )}
          {settled.length > 0 ? (
            <div className="mt-3">
              <button type="button" className="text-xs text-zinc-500 underline decoration-white/15 underline-offset-4 hover:text-zinc-300" onClick={() => setShowSettled((v) => !v)}>
                {showSettled ? "Sembunyikan" : "Lihat"} {settled.length} yang lunas
              </button>
              {showSettled ? <ul className="divide-y divide-white/[0.05]">{settled.map(debtRow)}</ul> : null}
            </div>
          ) : null}
        </Section>
      </div>

      {/* ---- Sheets ---- */}
      <Sheet
        open={billForm !== null}
        title={billForm?.id ? "Ubah tagihan" : "Tagihan baru"}
        onClose={() => setBillForm(null)}
        onSubmit={saveBill}
        submitLabel="Simpan"
        canSubmit={Boolean(billForm?.name?.trim()) && billAmountOf(billForm ?? {}) > 0}
      >
        <label className={labelClass}>
          Nama
          <input className={fieldClass} value={billForm?.name ?? ""} onChange={(e) => setBillForm((f) => ({ ...f, name: e.target.value }))} placeholder="mis. Kos, Netflix" autoFocus />
        </label>
        <div className="grid grid-cols-3 rounded-xl border border-white/10 bg-[#0a0e10] p-1" role="group" aria-label="Mata uang">
          {(["IDR", "USD", "EUR"] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={(billForm?.currency ?? "IDR") === c}
              className={`rounded-lg py-2 text-sm font-semibold transition-colors ${(billForm?.currency ?? "IDR") === c ? "bg-[#e8e4d8] text-[#0d1113]" : "text-zinc-400 hover:text-zinc-100"}`}
              onClick={() => setBillForm((f) => ({ ...f, currency: c, amountText: (f?.currency ?? "IDR") === c ? f?.amountText : "" }))}
            >
              {c === "IDR" ? "Rp · IDR" : c === "USD" ? "$ · USD" : "€ · EUR"}
            </button>
          ))}
        </div>
        {(billForm?.currency ?? "IDR") === "IDR" ? (
          <MoneyInput value={billForm?.amountText ?? ""} onChange={(v) => setBillForm((f) => ({ ...f, amountText: v }))} />
        ) : (
          <label className={labelClass}>
            Nominal
            <span className="relative mt-1.5 block">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-zinc-500">{billForm?.currency === "USD" ? "$" : "€"}</span>
              <input
                inputMode="decimal"
                autoComplete="off"
                value={billForm?.amountText ?? ""}
                onChange={(e) => setBillForm((f) => ({ ...f, amountText: e.target.value.replace(/[^\d.,]/g, "") }))}
                placeholder="0.00"
                className="w-full rounded-xl border border-white/10 bg-white/5 py-2.5 pl-9 pr-3 text-lg font-semibold tabular-nums text-zinc-50 placeholder:text-zinc-600 focus:border-[#6f9bd8]/50 focus:outline-none focus:ring-1 focus:ring-[#6f9bd8]/40"
              />
            </span>
            <span className="mt-1.5 block text-xs text-zinc-500">
              {rates && billForm?.currency && billForm.currency !== "IDR" && parseDecimal(billForm.amountText ?? "") > 0
                ? `≈ ${formatIdr(Math.round(parseDecimal(billForm.amountText ?? "") * rates[billForm.currency]))} dengan kurs hari ini.`
                : "Perkiraan Rupiah memakai kurs hari ini."}
            </span>
          </label>
        )}
        <label className={labelClass}>
          Jatuh tempo tiap tanggal
          <input type="number" min={1} max={31} className={fieldClass} value={billForm?.day ?? ""} onChange={(e) => setBillForm((f) => ({ ...f, day: Number(e.target.value) }))} />
        </label>
        {billForm?.id ? (
          <button type="button" className="text-sm text-red-300/90 hover:text-red-300" onClick={() => { remove("bills", billForm.id!, billForm.name ?? "bill"); setBillForm(null); }}>
            Hapus tagihan ini
          </button>
        ) : null}
      </Sheet>

      <Sheet
        open={goalForm !== null}
        title={goalForm?.id ? "Ubah target" : "Target baru"}
        onClose={() => setGoalForm(null)}
        onSubmit={saveGoal}
        submitLabel="Simpan"
        canSubmit={Boolean(goalForm?.name?.trim()) && parseIdrInput(goalForm?.targetText ?? "") > 0}
      >
        <label className={labelClass}>
          Menabung untuk
          <input className={fieldClass} value={goalForm?.name ?? ""} onChange={(e) => setGoalForm((f) => ({ ...f, name: e.target.value }))} placeholder="mis. Laptop baru" autoFocus />
        </label>
        <MoneyInput label="Target" value={goalForm?.targetText ?? ""} onChange={(v) => setGoalForm((f) => ({ ...f, targetText: v }))} />
        <label className={labelClass}>
          Hitung dari saldo akun
          <GlassSelect value={goalForm?.accountId ?? ""} onChange={(v) => setGoalForm((f) => ({ ...f, accountId: v }))} options={[{ value: "", label: "Tidak, isi manual" }, ...accountOptions]} aria-label="Akun terkait" />
        </label>
        {goalForm?.accountId ? null : <MoneyInput label="Sudah terkumpul" value={goalForm?.savedText ?? ""} onChange={(v) => setGoalForm((f) => ({ ...f, savedText: v }))} />}
        <label className={labelClass}>
          Tenggat <span className="text-zinc-600">(opsional)</span>
          <input type="date" className={fieldClass} value={goalForm?.deadline ?? ""} onChange={(e) => setGoalForm((f) => ({ ...f, deadline: e.target.value }))} />
        </label>
        {goalForm?.id ? (
          <button type="button" className="text-sm text-red-300/90 hover:text-red-300" onClick={() => { remove("goals", goalForm.id!, goalForm.name ?? "goal"); setGoalForm(null); }}>
            Hapus target ini
          </button>
        ) : null}
      </Sheet>

      <Sheet
        open={debtForm !== null}
        title="Catatan utang baru"
        onClose={() => setDebtForm(null)}
        onSubmit={saveDebt}
        submitLabel="Simpan"
        canSubmit={Boolean(debtForm?.person?.trim()) && parseIdrInput(debtForm?.amountText ?? "") > 0}
      >
        <div className="grid grid-cols-2 rounded-xl border border-white/10 bg-[#0a0e10] p-1" role="group" aria-label="Arah">
          {(["owed_to_me", "i_owe"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={debtForm?.direction === v}
              className={`rounded-lg py-2 text-sm font-semibold transition-colors ${debtForm?.direction === v ? "bg-[#e8e4d8] text-[#0d1113]" : "text-zinc-400 hover:text-zinc-100"}`}
              onClick={() => setDebtForm((f) => ({ ...f, direction: v }))}
            >
              {v === "owed_to_me" ? "Saya meminjamkan" : "Saya meminjam"}
            </button>
          ))}
        </div>
        <label className={labelClass}>
          {debtForm?.direction === "i_owe" ? "Dari" : "Kepada"}
          <input className={fieldClass} value={debtForm?.person ?? ""} onChange={(e) => setDebtForm((f) => ({ ...f, person: e.target.value }))} placeholder="Nama" autoFocus />
        </label>
        <MoneyInput value={debtForm?.amountText ?? ""} onChange={(v) => setDebtForm((f) => ({ ...f, amountText: v }))} />
        <label className={labelClass}>
          Catatan <span className="text-zinc-600">(opsional)</span>
          <input className={fieldClass} value={debtForm?.note ?? ""} onChange={(e) => setDebtForm((f) => ({ ...f, note: e.target.value }))} />
        </label>
        <label className={labelClass}>
          Catat juga di Cashflow
          <GlassSelect
            value={debtForm?.accountId ?? ""}
            onChange={(v) => setDebtForm((f) => ({ ...f, accountId: v }))}
            options={[{ value: "", label: "Jangan dicatat" }, ...accountOptions.map((o) => ({ ...o, label: `${debtForm?.direction === "i_owe" ? "Masuk ke" : "Keluar dari"} ${o.label}` }))]}
            aria-label="Catat di Cashflow"
          />
        </label>
      </Sheet>

      <Sheet open={settle !== null} title={settle ? `Lunasi dengan ${settle.debt.person}` : ""} onClose={() => setSettle(null)} onSubmit={confirmSettle} submitLabel="Tandai lunas">
        {settle ? (
          <>
            <p className="text-sm text-zinc-400">
              {settle.debt.direction === "owed_to_me" ? `${settle.debt.person} sudah membayar` : `Kamu sudah membayar ${settle.debt.person}`}{" "}
              <span className="font-semibold text-zinc-100">{formatIdr(settle.debt.amount)}</span>.
            </p>
            <label className={labelClass}>
              Catat pembayarannya di Cashflow
              <GlassSelect
                value={settle.accountId}
                onChange={(v) => setSettle((s) => (s ? { ...s, accountId: v } : s))}
                options={[{ value: "", label: "Jangan dicatat" }, ...accountOptions.map((o) => ({ ...o, label: `${settle.debt.direction === "owed_to_me" ? "Masuk ke" : "Keluar dari"} ${o.label}` }))]}
                aria-label="Catat pembayaran"
              />
            </label>
          </>
        ) : null}
      </Sheet>

      <BudgetModal open={budgetOpen} onClose={() => setBudgetOpen(false)} />
      <ToastHost />
    </div>
  );
}
