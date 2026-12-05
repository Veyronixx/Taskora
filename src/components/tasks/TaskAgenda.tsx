import { useMemo, useState } from "react";
import type { Task } from "@/types";
import { useAppStore } from "@/store/useAppStore";
import { calendarDateInTimeZone } from "@/lib/date";
import { isTaskCheckedOff } from "@/lib/taskState";
import { formatIdr } from "@/lib/finance/format";
import { TaskModal } from "@/components/tasks/TaskModal";
import { GlassSelect } from "@/components/ui/GlassSelect";

// Same denomination hues as the wallet, so a project keeps one colour everywhere.
const HUES = ["#c8463f", "#3f6fb5", "#3e9a6a", "#8a5bb8", "#9b6b3a"];

type Bucket = "overdue" | "today" | "week" | "later" | "someday" | "done";
const BUCKETS: { id: Bucket; label: string }[] = [
  { id: "overdue", label: "Telat" },
  { id: "today", label: "Hari ini" },
  { id: "week", label: "7 hari ke depan" },
  { id: "later", label: "Nanti" },
  { id: "someday", label: "Tanpa tanggal" },
  { id: "done", label: "Selesai" },
];

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const;

function addDays(ymd: string, n: number): string {
  const d = new Date(ymd + "T12:00:00");
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

function daysBetween(a: string, b: string): number {
  return Math.round((new Date(b + "T12:00:00").getTime() - new Date(a + "T12:00:00").getTime()) / 864e5);
}

function dueText(due: string, today: string): string {
  const n = daysBetween(today, due);
  if (n === 0) return "Hari ini";
  if (n === 1) return "Besok";
  if (n < 0) return `telat ${-n} hr`;
  if (n < 7) return new Date(due + "T12:00:00").toLocaleDateString("id-ID", { weekday: "short" });
  return new Date(due + "T12:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}

function PriorityMark({ p }: { p: Task["priority"] }) {
  const n = p === "high" ? 3 : p === "medium" ? 2 : 1;
  return (
    <span className="inline-flex items-end gap-[2px]" title={`${p} priority`} aria-label={`${p} priority`}>
      {[1, 2, 3].map((i) => (
        <span key={i} className={`w-[3px] rounded-sm ${i <= n ? (p === "high" ? "bg-[#e0675d]" : "bg-zinc-300") : "bg-white/15"}`} style={{ height: 4 + i * 3 }} />
      ))}
    </span>
  );
}

export function TaskAgenda() {
  const tasks = useAppStore((s) => s.tasks);
  const projects = useAppStore((s) => s.projects);
  const transactions = useAppStore((s) => s.transactions);
  const toggleTaskDone = useAppStore((s) => s.toggleTaskDone);
  const addTask = useAppStore((s) => s.addTask);
  const updateTask = useAppStore((s) => s.updateTask);
  const getStats = useAppStore((s) => s.getStats);
  const tz = useAppStore((s) => s.notifications?.timezone?.trim() || "Asia/Jakarta");
  const today = calendarDateInTimeZone(tz);

  const [query, setQuery] = useState("");
  const [projectId, setProjectId] = useState<string>("all");
  const [showDone, setShowDone] = useState(false);
  const [draft, setDraft] = useState("");
  const [draftProject, setDraftProject] = useState<string>("");
  const [editing, setEditing] = useState<Task | null>(null);

  const hueOf = (pid: string) => HUES[Math.max(0, projects.findIndex((p) => p.id === pid)) % HUES.length];
  const projectName = (pid: string) => projects.find((p) => p.id === pid)?.name ?? "Tanpa proyek";

  const buckets = useMemo(() => {
    const q = query.trim().toLowerCase();
    const weekEnd = addDays(today, 7);
    const out: Record<Bucket, Task[]> = { overdue: [], today: [], week: [], later: [], someday: [], done: [] };
    for (const t of tasks) {
      if (projectId !== "all" && t.projectId !== projectId) continue;
      if (q && !`${t.title} ${t.tag ?? ""}`.toLowerCase().includes(q)) continue;
      if (isTaskCheckedOff(t, today)) out.done.push(t);
      else if (t.status === "daily") out.today.push(t);
      else if (!t.dueDate) out.someday.push(t);
      else if (t.dueDate < today) out.overdue.push(t);
      else if (t.dueDate === today) out.today.push(t);
      else if (t.dueDate <= weekEnd) out.week.push(t);
      else out.later.push(t);
    }
    const byDueThenPriority = (a: Task, b: Task) =>
      (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    for (const k of Object.keys(out) as Bucket[]) out[k].sort(byDueThenPriority);
    return out;
  }, [tasks, projectId, query, today]);

  // Progres hari ini: everything due today or daily, checked or not.
  const todayAll = tasks.filter((t) => t.status === "daily" || t.dueDate === today);
  const todayDone = todayAll.filter((t) => isTaskCheckedOff(t, today)).length;
  const { streak, totalTasks, completedTasks } = getStats();
  const moneyToday = transactions.filter((t) => t.date === today && !t.transferId);
  const moneyNet = moneyToday.reduce((s, t) => s + (t.type === "income" ? t.amount : -t.amount), 0);

  const openCount = buckets.overdue.length + buckets.today.length + buckets.week.length + buckets.later.length + buckets.someday.length;
  const dateLine = new Date(today + "T12:00:00").toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" });
  const quickProject = draftProject || (projectId !== "all" ? projectId : projects[0]?.id ?? "");

  const submitDraft = () => {
    const title = draft.trim();
    if (!title || !quickProject) return;
    addTask(quickProject, { title, dueDate: today, priority: "medium" });
    setDraft("");
  };

  const projectOptions = [{ value: "all", label: "Semua proyek" }, ...projects.map((p) => ({ value: p.id, label: p.name }))];

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm text-zinc-500">{dateLine}</p>
        <h1 className="mt-1 text-[28px] font-bold leading-tight tracking-tight text-zinc-50 [font-stretch:112%] md:text-4xl">
          {openCount === 0 ? "Semua beres" : `${buckets.today.length} untuk hari ini`}
          {buckets.overdue.length > 0 ? <span className="text-[#e0675d]"> + {buckets.overdue.length} telat</span> : null}
        </h1>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8">
        <div className="min-w-0 space-y-6">
          {/* Quick capture */}
          {projects.length > 0 ? (
            <form
              className="flex items-center gap-2 rounded-2xl border border-white/10 bg-[#11171a] p-1.5 pl-4 focus-within:border-[#6f9bd8]/60"
              onSubmit={(e) => {
                e.preventDefault();
                submitDraft();
              }}
            >
              <svg className="h-4 w-4 shrink-0 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" aria-hidden>
                <path d="M12 5v14M5 12h14" />
              </svg>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Tambah task untuk hari ini"
                aria-label="Judul task baru"
                className="min-w-0 flex-1 bg-transparent py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
              />
              <select
                value={quickProject}
                onChange={(e) => setDraftProject(e.target.value)}
                aria-label="Proyek untuk task baru"
                className="max-w-[38%] truncate rounded-lg border border-white/10 bg-[#0a0e10] px-2 py-1.5 text-xs text-zinc-300 focus:outline-none [color-scheme:dark]"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <button type="submit" disabled={!draft.trim()} className="rounded-xl bg-[#e8e4d8] px-3.5 py-2 text-sm font-semibold text-[#0d1113] transition-opacity disabled:opacity-30">
                Tambah
              </button>
            </form>
          ) : (
            <div className="rounded-2xl border border-dashed border-white/10 px-5 py-6 text-sm text-zinc-400">
              Task disimpan di dalam proyek.{" "}
              <a href="/projects" className="font-medium text-[#b5cdf0] underline decoration-white/20 underline-offset-4 hover:decoration-[#b5cdf0]">Buat proyek pertama</a>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Cari task</span>
              <svg className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" aria-hidden>
                <path d="M21 21l-4.35-4.35M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari task atau label"
                className="w-full rounded-lg border border-white/10 bg-[#0a0e10] py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#6f9bd8]/60 focus:outline-none"
              />
            </label>
            <GlassSelect className="min-w-[150px]" value={projectId} onChange={setProjectId} options={projectOptions} aria-label="Filter proyek" />
          </div>

          {/* Agenda by time horizon */}
          {openCount === 0 && buckets.done.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
              <p className="text-sm font-medium text-zinc-200">{tasks.length === 0 ? "Belum ada task" : "Tidak ada yang cocok"}</p>
              <p className="mt-1 text-sm text-zinc-500">{tasks.length === 0 ? "Ketik satu di atas untuk mulai." : "Kosongkan pencarian atau pilih proyek lain."}</p>
            </div>
          ) : (
            <div className="space-y-6">
              {BUCKETS.filter((b) => b.id !== "done" || showDone).map((b) => {
                const list = buckets[b.id];
                if (list.length === 0) return null;
                return (
                  <section key={b.id} aria-labelledby={`b-${b.id}`}>
                    <h2 id={`b-${b.id}`} className={`mb-2 flex items-baseline gap-2 text-sm font-semibold ${b.id === "overdue" ? "text-[#e0675d]" : "text-zinc-200"}`}>
                      {b.label}
                      <span className="text-xs font-normal tabular-nums text-zinc-500">{list.length}</span>
                    </h2>
                    <ul className="divide-y divide-white/[0.05] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11171a]">
                      {list.map((t) => {
                        const checked = isTaskCheckedOff(t, today);
                        return (
                          <li key={t.id} className="group flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-white/[0.03] sm:px-4">
                            <button
                              type="button"
                              onClick={() => toggleTaskDone(t.id)}
                              className={`relative flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors duration-150 after:absolute after:-inset-3 after:content-[''] ${
                                checked ? "border-[#5cb98a] bg-[#5cb98a]" : "border-zinc-500 hover:border-[#e8e4d8]"
                              }`}
                              aria-label={checked ? `Tandai ${t.title} belum selesai` : `Tandai ${t.title} selesai`}
                            >
                              {checked ? (
                                <svg className="h-3.5 w-3.5 text-[#0d1113]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                                </svg>
                              ) : null}
                            </button>
                            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setEditing(t)}>
                              <p className={`truncate text-sm font-medium ${checked ? "text-zinc-500 line-through" : "text-zinc-100"}`}>{t.title}</p>
                              <p className="mt-0.5 flex items-center gap-2 truncate text-xs text-zinc-500">
                                <span className="inline-flex items-center gap-1.5">
                                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: hueOf(t.projectId) }} aria-hidden />
                                  {projectName(t.projectId)}
                                </span>
                                {t.tag ? <span>#{t.tag}</span> : null}
                                {t.status === "in_progress" ? <span className="text-[#b5cdf0]">Dikerjakan</span> : null}
                                {t.status === "daily" ? <span>Harian{t.reminderTime ? ` · ${t.reminderTime}` : ""}</span> : null}
                              </p>
                            </button>
                            <PriorityMark p={t.priority} />
                            <span className={`w-16 shrink-0 text-right text-xs tabular-nums ${t.dueDate && t.dueDate < today && !checked ? "text-[#e0675d]" : "text-zinc-500"}`}>
                              {t.dueDate ? dueText(t.dueDate, today) : "—"}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
              {buckets.done.length > 0 ? (
                <button type="button" className="text-sm font-medium text-zinc-400 hover:text-zinc-100" onClick={() => setShowDone((v) => !v)}>
                  {showDone ? "Sembunyikan yang selesai" : `Lihat ${buckets.done.length} yang selesai`}
                </button>
              ) : null}
            </div>
          )}
        </div>

        {/* Day panel */}
        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start" aria-label="Ringkasan hari ini">
          <section className="rounded-3xl border border-white/[0.08] bg-[#0a0e10] p-5">
            <h2 className="text-sm font-semibold text-zinc-200">Progres hari ini</h2>
            <p className="mt-3 text-4xl font-bold tabular-nums tracking-tight text-zinc-50 [font-stretch:108%]">
              {todayDone}
              <span className="text-xl text-zinc-500">/{todayAll.length}</span>
            </p>
            <div className="mt-3 flex gap-1" aria-hidden>
              {todayAll.length === 0 ? (
                <span className="h-2 flex-1 rounded-full bg-white/[0.06]" />
              ) : (
                todayAll.slice(0, 24).map((t, i) => (
                  <span key={t.id} className={`h-2 flex-1 rounded-full ${i < todayDone ? "bg-[#5cb98a]" : "bg-white/[0.08]"}`} />
                ))
              )}
            </div>
            <dl className="mt-5 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-4 text-center">
              <div>
                <dt className="text-[11px] text-zinc-500">Streak</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-zinc-100">{streak}d</dd>
              </div>
              <div>
                <dt className="text-[11px] text-zinc-500">Selesai</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-zinc-100">{completedTasks}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-zinc-500">Semua task</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-zinc-100">{totalTasks}</dd>
              </div>
            </dl>
          </section>

          <a href="/finance" className="block rounded-3xl border border-white/[0.08] bg-[#11171a] p-5 transition-colors hover:border-white/20">
            <span className="flex items-center justify-between text-sm font-semibold text-zinc-200">
              Uang hari ini
              <svg className="h-4 w-4 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M9 6l6 6-6 6" />
              </svg>
            </span>
            <span className={`mt-2 block text-2xl font-bold tabular-nums ${moneyNet > 0 ? "text-[#5cb98a]" : moneyNet < 0 ? "text-[#e0675d]" : "text-zinc-100"}`}>
              {moneyNet > 0 ? "+" : moneyNet < 0 ? "−" : ""}
              {formatIdr(Math.abs(moneyNet))}
            </span>
            <span className="mt-1 block text-xs text-zinc-500">
              {moneyToday.length === 0 ? "Belum ada transaksi hari ini" : `${moneyToday.length} transaksi hari ini`}
            </span>
          </a>
        </aside>
      </div>

      {editing ? (
        <TaskModal
          open
          projectId={editing.projectId}
          initial={editing}
          onClose={() => setEditing(null)}
          onSave={(data) => {
            updateTask(editing.id, data);
            setEditing(null);
          }}
        />
      ) : null}
    </div>
  );
}
