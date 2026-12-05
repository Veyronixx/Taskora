import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useStoreHydration } from "@/hooks/useStoreHydration";
import { useAppStore } from "@/store/useAppStore";
import { formatIdr } from "@/lib/finance/format";
import { addDays } from "@/lib/finance/plan";
import { denomHue } from "@/lib/finance/hues";
import { todayString } from "@/lib/date";
import { getUserEmail } from "@/lib/client/userEmail";
import { showToast } from "@/store/useToastStore";
import type { Category, Transaction } from "@/types";

const AccountBalanceChart = lazy(() => import("./AccountBalanceChart").then((m) => ({ default: m.AccountBalanceChart })));

const IN = "text-[#5cb98a]";
const OUT = "text-[#e0675d]";
const panel = "rounded-3xl border border-white/[0.08] bg-[#11171a] p-5 sm:p-6";

function shiftMonth(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
const monthLabel = (ym: string, opts: Intl.DateTimeFormatOptions = { month: "long", year: "numeric" }) =>
  new Date(`${ym}-15T12:00:00`).toLocaleDateString("id-ID", opts);
const daysIn = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};
const catName = (t: Transaction, cats: Category[]) => cats.find((c) => c.id === t.categoryId)?.name ?? t.category ?? "Tanpa kategori";

function pctChange(cur: number, prev: number): string | null {
  if (prev === 0) return cur === 0 ? null : "baru";
  const p = Math.round(((cur - prev) / prev) * 100);
  return `${p > 0 ? "+" : ""}${p}%`;
}

export function ReviewView() {
  const ready = useStoreHydration();
  const transactions = useAppStore((s) => s.transactions);
  const categories = useAppStore((s) => s.categories);
  const accounts = useAppStore((s) => s.accounts);

  const today = todayString();
  const thisYm = today.slice(0, 7);
  const [ym, setYm] = useState(thisYm);
  const [day, setDay] = useState<string | null>(null);
  const prevYm = shiftMonth(ym, -1);

  // Early in a month there is nothing to review yet: open on last month instead.
  const opened = useRef(false);
  useEffect(() => {
    if (!ready || opened.current) return;
    opened.current = true;
    if (!transactions.some((t) => t.date.startsWith(thisYm) && !t.transferId)) setYm(shiftMonth(thisYm, -1));
  }, [ready, transactions, thisYm]);

  const stats = useMemo(() => {
    const real = transactions.filter((t) => !t.transferId);
    const cur = real.filter((t) => t.date.startsWith(ym));
    const prev = real.filter((t) => t.date.startsWith(prevYm));
    const sum = (rows: Transaction[], type: Transaction["type"]) => rows.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);

    const byDay = new Map<string, number>();
    for (const t of cur) if (t.type === "expense") byDay.set(t.date, (byDay.get(t.date) ?? 0) + t.amount);

    const catMap = new Map<string, { cur: number; prev: number }>();
    for (const [rows, key] of [[cur, "cur"], [prev, "prev"]] as const) {
      for (const t of rows) {
        if (t.type !== "expense") continue;
        const n = catName(t, categories);
        const row = catMap.get(n) ?? { cur: 0, prev: 0 };
        row[key] += t.amount;
        catMap.set(n, row);
      }
    }
    const cats = [...catMap.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.cur - a.cur || b.prev - a.prev);

    const income = sum(cur, "income");
    const expense = sum(cur, "expense");
    return {
      income,
      expense,
      prevIncome: sum(prev, "income"),
      prevExpense: sum(prev, "expense"),
      byDay,
      cats,
      biggest: cur.filter((t) => t.type === "expense").sort((a, b) => b.amount - a.amount).slice(0, 5),
      saveRate: income > 0 ? Math.round(((income - expense) / income) * 100) : null,
      count: cur.length,
    };
  }, [transactions, categories, ym, prevYm]);

  // End-of-day balance per account over the three months ending with the selected one (stops at today).
  const balanceRows = useMemo(() => {
    const start = `${shiftMonth(ym, -2)}-01`;
    const monthEnd = `${ym}-${String(daysIn(ym)).padStart(2, "0")}`;
    const end = monthEnd < today ? monthEnd : today;
    if (start > end) return [];
    const sorted = [...transactions].sort((a, b) => a.date.localeCompare(b.date));
    const bal = new Map(accounts.map((a) => [a.id, 0]));
    let i = 0;
    const step = (t: Transaction) => {
      if (bal.has(t.accountId)) bal.set(t.accountId, bal.get(t.accountId)! + (t.type === "income" ? t.amount : -t.amount));
    };
    while (i < sorted.length && sorted[i].date < start) step(sorted[i++]);
    const rows: Record<string, number | string>[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) {
      while (i < sorted.length && sorted[i].date === d) step(sorted[i++]);
      const row: Record<string, number | string> = { label: new Date(d + "T12:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short" }) };
      for (const a of accounts) row[a.id] = bal.get(a.id) ?? 0;
      rows.push(row);
    }
    return rows;
  }, [transactions, accounts, ym, today]);

  const download = (scope: "month" | "year") => {
    const email = getUserEmail();
    if (!email) {
      showToast("Email tidak ditemukan, coba login ulang.", "error");
      return;
    }
    const [y, m] = ym.split("-");
    window.location.href = `/api/reports/monthly?email=${encodeURIComponent(email)}&year=${y}&month=${Number(m)}${scope === "year" ? "&scope=year" : ""}`;
  };

  if (!ready) {
    return (
      <div className="animate-pulse space-y-6">
        <div className="h-10 w-48 rounded-lg bg-white/5" />
        <div className="h-24 rounded-2xl bg-white/[0.04]" />
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="h-80 rounded-3xl bg-white/[0.04]" />
          <div className="h-80 rounded-3xl bg-white/[0.04]" />
        </div>
      </div>
    );
  }

  // Calendar grid, weeks start Monday.
  const first = new Date(`${ym}-01T12:00:00`);
  const lead = (first.getDay() + 6) % 7;
  const n = daysIn(ym);
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, k) => `${ym}-${String(k + 1).padStart(2, "0")}`)];
  const maxDay = Math.max(1, ...stats.byDay.values());
  const dayRows = day ? transactions.filter((t) => t.date === day && !t.transferId) : [];
  const maxCat = Math.max(1, ...stats.cats.slice(0, 8).flatMap((c) => [c.cur, c.prev]));
  const net = stats.income - stats.expense;

  const strip = [
    { k: "Masuk", v: formatIdr(stats.income), d: pctChange(stats.income, stats.prevIncome), good: stats.income >= stats.prevIncome, c: IN },
    { k: "Keluar", v: formatIdr(stats.expense), d: pctChange(stats.expense, stats.prevExpense), good: stats.expense <= stats.prevExpense, c: OUT },
    { k: "Bersih", v: `${net < 0 ? "−" : "+"}${formatIdr(Math.abs(net))}`, d: null, good: true, c: net < 0 ? OUT : "text-zinc-50" },
    { k: "Tersimpan", v: stats.saveRate === null ? "—" : `${stats.saveRate}%`, d: null, good: true, c: "text-zinc-50", s: "dari pemasukan" },
  ];

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-zinc-50 [font-stretch:112%] md:text-4xl">Laporan</h1>
          <p className="mt-2 text-sm text-zinc-500">
            {monthLabel(ym)} dibanding {monthLabel(prevYm, { month: "long" })}. Transfer antar akunmu tidak dihitung.
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
        <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#0a0e10] p-1">
          <button type="button" className="rounded-lg px-3 py-2 text-sm text-zinc-300 hover:bg-white/[0.06]" aria-label="Bulan sebelumnya" onClick={() => { setYm(shiftMonth(ym, -1)); setDay(null); }}>
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 18l-6-6 6-6" /></svg>
          </button>
          <span className="min-w-[8.5rem] text-center text-sm font-semibold text-zinc-100">{monthLabel(ym)}</span>
          <button type="button" className="rounded-lg px-3 py-2 text-sm text-zinc-300 hover:bg-white/[0.06] disabled:opacity-30" aria-label="Bulan berikutnya" disabled={ym >= thisYm} onClick={() => { setYm(shiftMonth(ym, 1)); setDay(null); }}>
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 6l6 6-6 6" /></svg>
          </button>
        </div>
          <div className="inline-flex rounded-xl border border-white/10" role="group" aria-label="Unduh laporan Excel">
            <button type="button" className="inline-flex items-center gap-1.5 rounded-l-xl px-3 py-2 text-sm font-medium text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-100" onClick={() => download("month")} title={`Unduh laporan ${monthLabel(ym)} (Excel)`}>
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14" /></svg>
              Excel bulan ini
            </button>
            <button type="button" className="rounded-r-xl border-l border-white/10 px-3 py-2 text-sm font-medium text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-100" onClick={() => download("year")} title={`Unduh laporan tahun ${ym.slice(0, 4)} (Excel)`}>
              Tahun {ym.slice(0, 4)}
            </button>
          </div>
        </div>
      </header>

      <dl className="grid grid-cols-2 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0e10] lg:grid-cols-4">
        {strip.map((x, i) => (
          <div key={x.k} className={`p-5 ${i % 2 === 1 ? "border-l border-white/[0.06]" : ""} ${i >= 2 ? "border-t border-white/[0.06] lg:border-t-0" : ""} ${i === 2 ? "lg:border-l" : ""}`}>
            <dt className="text-xs text-zinc-500">{x.k}</dt>
            <dd className={`mt-1 text-xl font-bold tabular-nums tracking-tight sm:text-2xl ${x.c}`}>{x.v}</dd>
            <dd className="mt-0.5 text-xs text-zinc-500">
              {x.d ? <span className={x.good ? IN : OUT}>{x.d}</span> : null}
              {x.d ? " vs bulan lalu" : x.s ?? ""}
            </dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* 1. Spending calendar */}
        <section className={panel} aria-labelledby="cal-h">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="cal-h" className="text-base font-semibold text-zinc-100">Pengeluaran per hari</h2>
            <span className="text-xs text-zinc-500">Makin pekat, makin besar. Ketuk satu hari.</span>
          </div>
          <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-[11px] text-zinc-500">
            {["S", "S", "R", "K", "J", "S", "M"].map((d, i) => (
              <span key={i}>{d}</span>
            ))}
            {cells.map((c, i) => {
              if (!c) return <span key={`x${i}`} />;
              const v = stats.byDay.get(c) ?? 0;
              const a = v ? 0.12 + 0.78 * Math.sqrt(v / maxDay) : 0;
              const future = c > today;
              return (
                <button
                  key={c}
                  type="button"
                  disabled={future}
                  aria-pressed={day === c}
                  aria-label={`${c}: ${formatIdr(v)}`}
                  title={`${c} · ${formatIdr(v)}`}
                  onClick={() => setDay(day === c ? null : c)}
                  className={`relative flex aspect-square items-center justify-center rounded-lg text-xs tabular-nums transition-colors disabled:opacity-25 ${day === c ? "ring-2 ring-[#e8e4d8]" : ""} ${c === today ? "outline outline-1 outline-offset-1 outline-[#6f9bd8]" : ""}`}
                  style={{ backgroundColor: v ? `rgba(224,103,93,${a})` : "rgba(255,255,255,0.04)", color: a > 0.55 ? "#0d1113" : "#d4cfc2" }}
                >
                  {Number(c.slice(8))}
                </button>
              );
            })}
          </div>
          {day ? (
            <div className="mt-4 border-t border-white/[0.06] pt-3">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-zinc-400">
                {new Date(day + "T12:00:00").toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })}
              </p>
              {dayRows.length === 0 ? (
                <p className="mt-2 text-sm text-zinc-500">Tidak ada transaksi.</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {dayRows.map((t) => (
                    <li key={t.id} className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate text-zinc-300">
                        {t.title} <span className="text-zinc-600">· {catName(t, categories)}</span>
                      </span>
                      <span className={`shrink-0 tabular-nums ${t.type === "income" ? IN : "text-zinc-200"}`}>
                        {t.type === "income" ? "+" : "−"}
                        {formatIdr(t.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </section>

        {/* 2. Categories vs last month */}
        <section className={panel} aria-labelledby="cmp-h">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="cmp-h" className="text-base font-semibold text-zinc-100">Kategori vs bulan lalu</h2>
            <span className="flex items-center gap-3 text-xs text-zinc-500">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-[#e0675d]" />{monthLabel(ym, { month: "short" })}</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-white/25" />{monthLabel(prevYm, { month: "short" })}</span>
            </span>
          </div>
          {stats.cats.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-500">Tidak ada pengeluaran di kedua bulan.</p>
          ) : (
            <ul className="mt-4 space-y-3.5">
              {stats.cats.slice(0, 8).map((c) => {
                const diff = c.cur - c.prev;
                return (
                  <li key={c.name}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="truncate text-zinc-200">{c.name}</span>
                      <span className="shrink-0 text-xs tabular-nums">
                        <span className="text-zinc-300">{formatIdr(c.cur)}</span>
                        {diff !== 0 ? (
                          <span className={`ml-2 ${diff > 0 ? OUT : IN}`}>
                            <svg className="mr-0.5 inline h-3 w-3 align-[-1px]" viewBox="0 0 12 12" fill="currentColor" aria-hidden><path d={diff > 0 ? "M6 2l4.5 7h-9z" : "M6 10L1.5 3h9z"} /></svg>{c.prev ? pctChange(c.cur, c.prev) : "baru"}
                          </span>
                        ) : null}
                      </span>
                    </div>
                    <div className="mt-1.5 space-y-1">
                      <div className="h-1.5 rounded-full bg-white/[0.04]">
                        <div className="h-full rounded-full bg-[#e0675d]/85" style={{ width: `${(c.cur / maxCat) * 100}%` }} />
                      </div>
                      <div className="h-1.5 rounded-full bg-white/[0.04]">
                        <div className="h-full rounded-full bg-white/25" style={{ width: `${(c.prev / maxCat) * 100}%` }} />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* 3. Balance per account */}
      <section className={panel} aria-labelledby="acc-h">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="acc-h" className="text-base font-semibold text-zinc-100">Saldo per akun, 3 bulan</h2>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
            {accounts.map((a, i) => (
              <li key={a.id} className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: denomHue(i) }} />
                {a.name}
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-4 h-[240px] w-full min-w-0 sm:h-[280px]">
          {balanceRows.length === 0 || accounts.length === 0 ? (
            <p className="flex h-full items-center justify-center text-sm text-zinc-500">Belum ada akun.</p>
          ) : (
            <Suspense fallback={<div className="h-full w-full animate-pulse rounded-xl bg-white/5" />}>
              <AccountBalanceChart rows={balanceRows} accounts={accounts} />
            </Suspense>
          )}
        </div>
      </section>

      {/* Biggest */}
      <section className={panel} aria-labelledby="big-h">
        <h2 id="big-h" className="text-base font-semibold text-zinc-100">Pengeluaran terbesar {monthLabel(ym, { month: "long" })}</h2>
        {stats.biggest.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">Belum ada pengeluaran bulan ini.</p>
        ) : (
          <ol className="mt-3 divide-y divide-white/[0.05]">
            {stats.biggest.map((t, i) => (
              <li key={t.id} className="flex items-center gap-3 py-2.5 text-sm">
                <span className="w-5 shrink-0 tabular-nums text-zinc-600">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-zinc-200">
                  {t.title} <span className="text-zinc-600">· {catName(t, categories)} · {new Date(t.date + "T12:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short" })}</span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-zinc-100">{formatIdr(t.amount)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
