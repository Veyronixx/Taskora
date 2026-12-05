import { useMemo, useState } from "react";
import { useStoreHydration } from "@/hooks/useStoreHydration";
import { useAppStore } from "@/store/useAppStore";
import type { Project, Task } from "@/types";
import { ProjectModal } from "@/components/projects/ProjectModal";
import { calendarDateInTimeZone } from "@/lib/date";
import { isTaskCheckedOff } from "@/lib/taskState";

// Same hue order as the wallet and the Today list, so a project keeps its colour everywhere.
export const PROJECT_HUES = ["#c8463f", "#3f6fb5", "#3e9a6a", "#8a5bb8", "#9b6b3a"];

const primaryBtn =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-[#e8e4d8] px-4 py-2.5 text-sm font-semibold text-[#0d1113] transition-colors duration-150 hover:bg-[#f4f1ea] active:bg-[#d4cfc2]";

const SEGMENTS: { key: "done" | "in_progress" | "daily" | "todo"; label: string; color: string }[] = [
  { key: "done", label: "selesai", color: "#5cb98a" },
  { key: "in_progress", label: "dikerjakan", color: "#6f9bd8" },
  { key: "daily", label: "harian", color: "#9a978d" },
  { key: "todo", label: "to do", color: "#3d4547" },
];

function nextDue(list: Task[], today: string): Task | undefined {
  return list
    .filter((t) => t.dueDate && !isTaskCheckedOff(t, today))
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))[0];
}

export function ProjectsManager() {
  const ready = useStoreHydration();
  const projects = useAppStore((s) => s.projects);
  const tasks = useAppStore((s) => s.tasks);
  const addProject = useAppStore((s) => s.addProject);
  const updateProject = useAppStore((s) => s.updateProject);
  const deleteProject = useAppStore((s) => s.deleteProject);
  const tz = useAppStore((s) => s.notifications?.timezone?.trim() || "Asia/Jakarta");
  const today = calendarDateInTimeZone(tz);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      projects.map((p, i) => {
        const list = tasks.filter((t) => t.projectId === p.id);
        const counts = { todo: 0, in_progress: 0, done: 0, daily: 0 };
        for (const t of list) {
          if (t.status === "daily") counts.daily += 1;
          else if (isTaskCheckedOff(t, today)) counts.done += 1;
          else counts[t.status] += 1;
        }
        const open = list.length - counts.done;
        return { p, hue: PROJECT_HUES[i % PROJECT_HUES.length], total: list.length, counts, open, next: nextDue(list, today) };
      }),
    [projects, tasks, today],
  );

  if (!ready) {
    return (
      <div className="space-y-3 animate-pulse">
        <div className="h-10 w-48 rounded-lg bg-white/5" />
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-2xl bg-white/[0.04]" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-zinc-50 [font-stretch:112%] md:text-4xl">Proyek</h1>
          <p className="mt-2 text-sm text-zinc-500">
            {projects.length} proyek · {rows.reduce((s, r) => s + r.open, 0)} task terbuka
          </p>
        </div>
        <button
          type="button"
          className={primaryBtn}
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" aria-hidden>
            <path d="M12 5v14M5 12h14" />
          </svg>
          Proyek baru
        </button>
      </header>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 px-6 py-14 text-center">
          <p className="text-sm font-medium text-zinc-200">Belum ada proyek</p>
          <p className="mt-1 text-sm text-zinc-500">Proyek mengelompokkan task yang berkaitan, misalnya “Kuliah” atau “Server”.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map(({ p, hue, total, counts, open, next }) => (
            <li key={p.id} className="group relative">
              <a
                href={`/project?id=${encodeURIComponent(p.id)}`}
                className="grid gap-4 rounded-2xl border border-white/[0.08] bg-[#11171a] p-5 transition-colors duration-150 hover:border-white/20 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] sm:items-center sm:gap-8 sm:p-6"
              >
                <div className="flex min-w-0 items-start gap-3.5 pr-16 sm:pr-0">
                  <span className="mt-1 h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: hue }} aria-hidden />
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-semibold tracking-tight text-zinc-50 [font-stretch:105%]">{p.name}</h2>
                    <p className="mt-1 line-clamp-1 text-sm text-zinc-500">{p.description || "Tanpa deskripsi"}</p>
                    <p className="mt-2 text-xs text-zinc-400">
                      {next ? (
                        <>
                          Berikutnya: <span className="text-zinc-200">{next.title}</span>
                          <span className={next.dueDate! < today ? "text-[#e0675d]" : "text-zinc-500"}> · {next.dueDate}</span>
                        </>
                      ) : open > 0 ? (
                        `${open} terbuka, belum ada tenggat`
                      ) : total > 0 ? (
                        "Semua selesai"
                      ) : (
                        "Kosong"
                      )}
                    </p>
                  </div>
                </div>
                <div>
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-white/[0.05]" aria-hidden>
                    {total > 0
                      ? SEGMENTS.map((s) =>
                          counts[s.key] > 0 ? (
                            <span key={s.key} style={{ width: `${(counts[s.key] / total) * 100}%`, backgroundColor: s.color }} className="h-full" />
                          ) : null,
                        )
                      : null}
                  </div>
                  <p className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
                    {SEGMENTS.map((s) => (
                      <span key={s.key} className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} aria-hidden />
                        <span className="tabular-nums text-zinc-300">{counts[s.key]}</span> {s.label}
                      </span>
                    ))}
                  </p>
                </div>
              </a>
              <div className="absolute right-3 top-3 flex gap-1 opacity-100 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-within:opacity-100">
                <button
                  type="button"
                  className="rounded-lg p-2 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
                  aria-label={`Ubah ${p.name}`}
                  onClick={() => {
                    setEditing(p);
                    setModalOpen(true);
                  }}
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="rounded-lg p-2 text-zinc-400 hover:bg-white/[0.06] hover:text-red-300"
                  aria-label={`Hapus ${p.name}`}
                  onClick={() => setConfirmId(p.id)}
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M6 7h12M10 7V5h4v2M8 7l1 12h6l1-12" />
                  </svg>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ProjectModal
        open={modalOpen}
        initial={editing}
        onClose={() => setModalOpen(false)}
        onSave={(name, description) => {
          if (editing) updateProject(editing.id, name, description);
          else addProject(name, description);
        }}
      />

      {confirmId ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-project-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#141b1e] p-6 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]">
            <h2 id="delete-project-title" className="text-lg font-semibold text-zinc-100">
              Hapus proyek?
            </h2>
            <p className="mt-2 text-sm text-zinc-400">Proyek dan semua task di dalamnya akan dihapus. Tidak bisa dibatalkan.</p>
            <div className="mt-8 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmId(null)} className="rounded-xl border border-white/10 px-4 py-2 text-sm text-zinc-300 hover:bg-white/[0.06]">
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteProject(confirmId);
                  setConfirmId(null);
                }}
                className="rounded-xl border border-red-500/30 bg-red-500/15 px-4 py-2 text-sm text-red-200 hover:bg-red-500/25"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
