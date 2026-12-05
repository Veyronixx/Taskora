import { useMemo } from "react";
import { useStoreHydration } from "@/hooks/useStoreHydration";
import { useAppStore } from "@/store/useAppStore";
import { ContributionGrid } from "@/components/analytics/ContributionGrid";
import { formatIdr } from "@/lib/finance/format";
import { PROJECT_HUES } from "@/components/projects/ProjectsManager";
import { calendarDateInTimeZone } from "@/lib/date";
import { isTaskCheckedOff } from "@/lib/taskState";

function compactIdr(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e9) return `${(n / 1e9).toFixed(1).replace(/\.0$/, "")} M`;
  if (a >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, "")} jt`;
  if (a >= 1e3) return `${Math.round(n / 1e3)} rb`;
  return String(Math.round(n));
}

export function AnalyticsView() {
  const ready = useStoreHydration();
  const getStats = useAppStore((s) => s.getStats);
  const completionHistory = useAppStore((s) => s.completionHistory);
  const tasks = useAppStore((s) => s.tasks);
  const projects = useAppStore((s) => s.projects);
  const transactions = useAppStore((s) => s.transactions);
  const tz = useAppStore((s) => s.notifications?.timezone?.trim() || "Asia/Jakarta");

  const months = useMemo(() => {
    const now = new Date();
    const out: { key: string; label: string; income: number; expense: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      out.push({ key, label: d.toLocaleDateString("id-ID", { month: "short" }), income: 0, expense: 0 });
    }
    for (const t of transactions) {
      const m = out.find((x) => t.date.startsWith(x.key));
      if (!m || t.transferId) continue;
      if (t.type === "income") m.income += t.amount;
      else m.expense += t.amount;
    }
    return out;
  }, [transactions]);

  const perProject = useMemo(() => {
    const today = calendarDateInTimeZone(tz);
    return projects.map((p, i) => {
      const list = tasks.filter((t) => t.projectId === p.id && t.status !== "daily");
      const done = list.filter((t) => isTaskCheckedOff(t, today)).length;
      return { p, hue: PROJECT_HUES[i % PROJECT_HUES.length], done, total: list.length };
    });
  }, [projects, tasks, tz]);

  if (!ready) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-10 w-48 rounded-lg bg-white/5" />
        <div className="h-24 rounded-2xl bg-white/[0.04]" />
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="h-72 rounded-3xl bg-white/[0.04]" />
          <div className="h-72 rounded-3xl bg-white/[0.04]" />
        </div>
      </div>
    );
  }

  const stats = getStats();
  const doneRate = stats.totalTasks === 0 ? 0 : Math.round((stats.completedTasks / stats.totalTasks) * 100);
  const activeDays30 = completionHistory.filter((d) => Date.now() - new Date(d + "T12:00:00").getTime() < 30 * 864e5).length;
  const maxMoney = Math.max(1, ...months.flatMap((m) => [m.income, m.expense]));
  const sixNet = months.reduce((s, m) => s + m.income - m.expense, 0);

  const strip = [
    { k: "Selesai", v: `${doneRate}%`, s: `${stats.completedTasks} dari ${stats.totalTasks} task` },
    { k: "Dikerjakan", v: String(tasks.filter((t) => t.status === "in_progress").length), s: "sedang berjalan" },
    { k: "Streak", v: `${stats.streak} hr`, s: "hari berturut-turut" },
    { k: "Hari aktif", v: String(activeDays30), s: "dari 30 hari terakhir" },
  ];

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-zinc-50 [font-stretch:112%] md:text-4xl">Statistik</h1>
        <p className="mt-2 text-sm text-zinc-500">Perkembangan kerja dan uang belakangan ini.</p>
      </header>

      <dl className="grid grid-cols-2 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11171a] lg:grid-cols-4">
        {strip.map((x, i) => (
          <div key={x.k} className={`p-5 ${i % 2 === 1 ? "border-l border-white/[0.06]" : ""} ${i >= 2 ? "border-t border-white/[0.06] lg:border-t-0" : ""} ${i === 2 ? "lg:border-l" : ""}`}>
            <dt className="text-xs text-zinc-500">{x.k}</dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums tracking-tight text-zinc-50 [font-stretch:108%]">{x.v}</dd>
            <dd className="mt-0.5 text-xs text-zinc-500">{x.s}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-white/[0.08] bg-[#0a0e10] p-5 sm:p-6" aria-labelledby="money-h">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="money-h" className="text-base font-semibold text-zinc-100">Uang, 6 bulan terakhir</h2>
            <span className={`text-sm font-semibold tabular-nums ${sixNet >= 0 ? "text-[#5cb98a]" : "text-[#e0675d]"}`}>
              {sixNet >= 0 ? "+" : "−"}
              {formatIdr(Math.abs(sixNet))} bersih
            </span>
          </div>
          <div className="mt-6 flex h-48 items-end gap-3" role="img" aria-label="Pemasukan dan pengeluaran per bulan">
            {months.map((m) => (
              <div key={m.key} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                <div className="flex h-full w-full items-end justify-center gap-1">
                  <div className="w-1/3 max-w-[18px] rounded-t bg-[#5cb98a]/85" style={{ height: `${(m.income / maxMoney) * 100}%` }} title={`Masuk ${formatIdr(m.income)}`} />
                  <div className="w-1/3 max-w-[18px] rounded-t bg-[#e0675d]/85" style={{ height: `${(m.expense / maxMoney) * 100}%` }} title={`Keluar ${formatIdr(m.expense)}`} />
                </div>
                <span className="text-[11px] text-zinc-500">{m.label}</span>
              </div>
            ))}
          </div>
          <table className="mt-5 w-full text-xs tabular-nums">
            <thead>
              <tr className="text-zinc-500">
                <th className="py-1 text-left font-normal" />
                {months.map((m) => (
                  <th key={m.key} className="py-1 text-right font-normal">{m.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th className="py-1 text-left font-normal text-[#5cb98a]">Masuk</th>
                {months.map((m) => (
                  <td key={m.key} className="py-1 text-right text-zinc-300">{compactIdr(m.income)}</td>
                ))}
              </tr>
              <tr>
                <th className="py-1 text-left font-normal text-[#e0675d]">Keluar</th>
                {months.map((m) => (
                  <td key={m.key} className="py-1 text-right text-zinc-300">{compactIdr(m.expense)}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </section>

        <section className="rounded-3xl border border-white/[0.08] bg-[#0a0e10] p-5 sm:p-6" aria-labelledby="proj-h">
          <h2 id="proj-h" className="text-base font-semibold text-zinc-100">Progres per proyek</h2>
          {perProject.length === 0 ? (
            <p className="mt-3 text-sm text-zinc-500">Belum ada proyek.</p>
          ) : (
            <ul className="mt-5 space-y-4">
              {perProject.map(({ p, hue, done, total }) => (
                <li key={p.id}>
                  <a href={`/project?id=${encodeURIComponent(p.id)}`} className="group block">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2 text-zinc-200 group-hover:text-zinc-50">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: hue }} aria-hidden />
                        <span className="truncate">{p.name}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-zinc-500">
                        {done}/{total}
                      </span>
                    </div>
                    <div className="mt-2 h-2 rounded-full bg-white/[0.05]">
                      <div className="h-full rounded-full" style={{ width: total ? `${(done / total) * 100}%` : "0%", backgroundColor: hue }} />
                    </div>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-3xl border border-white/[0.08] bg-[#0a0e10] p-5 sm:p-6" aria-labelledby="days-h">
        <h2 id="days-h" className="text-base font-semibold text-zinc-100">Hari kamu menyelesaikan sesuatu</h2>
        <p className="mt-1 text-sm text-zinc-500">Satu kotak satu hari. Terisi berarti ada minimal satu task yang selesai.</p>
        <div className="mt-5">
          <ContributionGrid completionDays={completionHistory} weeks={26} />
        </div>
      </section>
    </div>
  );
}
