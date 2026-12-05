import { useMemo, useState, type DragEvent } from "react";
import { useStoreHydration } from "@/hooks/useStoreHydration";
import { useAppStore } from "@/store/useAppStore";
import type { Task, TaskStatus } from "@/types";
import { TaskModal } from "@/components/tasks/TaskModal";
import { calendarDateInTimeZone } from "@/lib/date";
import { isTaskCheckedOff } from "@/lib/taskState";

interface ProjectTaskPanelProps {
  projectId: string;
}

const COLUMNS: { status: TaskStatus; label: string; hint?: string }[] = [
  { status: "todo", label: "To do" },
  { status: "in_progress", label: "Dikerjakan" },
  { status: "daily", label: "Harian", hint: "Centang direset tiap tengah malam" },
  { status: "done", label: "Selesai" },
];

const NEXT: Record<TaskStatus, TaskStatus> = { todo: "in_progress", in_progress: "done", done: "todo", daily: "daily" };

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const;

export function ProjectTaskPanel({ projectId }: ProjectTaskPanelProps) {
  const ready = useStoreHydration();
  const project = useAppStore((s) => s.projects.find((p) => p.id === projectId));
  const tasks = useAppStore((s) => s.tasks);
  const updateTask = useAppStore((s) => s.updateTask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const addTask = useAppStore((s) => s.addTask);
  const toggleTaskDone = useAppStore((s) => s.toggleTaskDone);
  const tz = useAppStore((s) => s.notifications?.timezone?.trim() || "Asia/Jakarta");
  const today = calendarDateInTimeZone(tz);

  const [taskModal, setTaskModal] = useState<{ mode: "add" | "edit"; task?: Task; status?: TaskStatus } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<TaskStatus | null>(null);

  const columns = useMemo(() => {
    const list = tasks.filter((t) => t.projectId === projectId);
    return COLUMNS.map((c) => ({
      ...c,
      tasks: list
        .filter((t) => t.status === c.status)
        .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9")),
    }));
  }, [tasks, projectId]);

  if (!ready) {
    return (
      <div className="grid animate-pulse gap-4 md:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-64 rounded-2xl bg-white/[0.04]" />
        ))}
      </div>
    );
  }

  if (!project) return null;

  const onDrop = (e: DragEvent, status: TaskStatus) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/task-id");
    setDragOver(null);
    if (id) updateTask(id, { status });
  };

  return (
    <div>
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
        {columns.map((col) => (
          <section
            key={col.status}
            aria-labelledby={`col-${col.status}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(col.status);
            }}
            onDragLeave={() => setDragOver((s) => (s === col.status ? null : s))}
            onDrop={(e) => onDrop(e, col.status)}
            className={`flex w-[82%] shrink-0 snap-start flex-col rounded-2xl border bg-[#0a0e10] p-2.5 transition-colors sm:w-[46%] md:w-auto ${
              dragOver === col.status ? "border-[#e8e4d8]/50" : "border-white/[0.07]"
            }`}
          >
            <header className="flex items-center justify-between px-1.5 pb-2.5 pt-1">
              <div>
                <h2 id={`col-${col.status}`} className="text-sm font-semibold text-zinc-200">
                  {col.label} <span className="ml-1 text-xs font-normal tabular-nums text-zinc-500">{col.tasks.length}</span>
                </h2>
                {col.hint ? <p className="text-[11px] text-zinc-500">{col.hint}</p> : null}
              </div>
              <button
                type="button"
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-100"
                aria-label={`Tambah task ke ${col.label}`}
                onClick={() => setTaskModal({ mode: "add", status: col.status })}
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" aria-hidden>
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </button>
            </header>
            <ul className="flex min-h-[120px] flex-1 flex-col gap-2">
              {col.tasks.length === 0 ? (
                <li className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-white/[0.07] px-3 py-6 text-center text-xs text-zinc-600">
                  Taruh task di sini
                </li>
              ) : (
                col.tasks.map((t) => {
                  const checked = isTaskCheckedOff(t, today);
                  const late = t.dueDate && t.dueDate < today && !checked;
                  return (
                    <li
                      key={t.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData("text/task-id", t.id)}
                      className="group cursor-grab rounded-xl border border-white/[0.07] bg-[#141b1e] p-3 transition-colors hover:border-white/20 active:cursor-grabbing"
                    >
                      <div className="flex items-start gap-2.5">
                        {t.status === "daily" ? (
                          <button
                            type="button"
                            onClick={() => toggleTaskDone(t.id)}
                            className={`hit relative mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] ${checked ? "border-[#5cb98a] bg-[#5cb98a]" : "border-zinc-500 hover:border-[#e8e4d8]"}`}
                            aria-label={checked ? `Batalkan centang ${t.title} hari ini` : `Centang ${t.title} hari ini`}
                          >
                            {checked ? (
                              <svg className="h-3 w-3 text-[#0d1113]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" aria-hidden>
                                <path d="M5 12.5l4.5 4.5L19 7.5" />
                              </svg>
                            ) : null}
                          </button>
                        ) : null}
                        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setTaskModal({ mode: "edit", task: t })}>
                          <p className={`text-sm font-medium leading-snug ${t.status === "done" ? "text-zinc-500 line-through" : "text-zinc-100"}`}>{t.title}</p>
                        </button>
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-zinc-500">
                        {t.priority === "high" ? <span className="font-semibold text-[#e0675d]">Tinggi</span> : t.priority === "low" ? <span>Rendah</span> : null}
                        {t.tag ? <span>#{t.tag}</span> : null}
                        {t.dueDate ? <span className={late ? "text-[#e0675d]" : ""}>{late ? `Telat · ${t.dueDate}` : t.dueDate}</span> : null}
                        {t.reminderTime ? <span>Ingatkan {t.reminderTime}</span> : null}
                        <span className="ml-auto flex gap-0.5">
                          {t.status !== "daily" ? (
                            <button
                              type="button"
                              className="rounded-md px-1.5 py-1 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
                              onClick={() => updateTask(t.id, { status: NEXT[t.status] })}
                              aria-label={`Pindahkan ${t.title} ke ${COLUMNS.find((c) => c.status === NEXT[t.status])?.label}`}
                            >
                              {t.status === "done" ? "Buka lagi" : "Pindah"}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="rounded-md px-1.5 py-1 text-zinc-500 hover:bg-white/[0.06] hover:text-red-300"
                            onClick={() => setConfirmDelete(t.id)}
                            aria-label={`Hapus ${t.title}`}
                          ><svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 7h12M10 7V5h4v2M8 7l1 12h6l1-12" /></svg></button>
                        </span>
                      </div>
                    </li>
                  );
                })
              )}
            </ul>
          </section>
        ))}
      </div>

      <TaskModal
        open={taskModal !== null}
        projectId={projectId}
        initial={taskModal?.mode === "edit" ? (taskModal.task ?? null) : null}
        onClose={() => setTaskModal(null)}
        onSave={(data) => {
          if (taskModal?.mode === "edit" && taskModal.task) {
            updateTask(taskModal.task.id, data);
          } else {
            // A column's + button picks the status unless the form changed it from the default.
            addTask(projectId, { ...data, status: data.status === "todo" && taskModal?.status ? taskModal.status : data.status });
          }
        }}
      />

      {confirmDelete ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#141b1e] p-6 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]">
            <h2 className="text-lg font-semibold text-zinc-100">Hapus task?</h2>
            <p className="mt-2 text-sm text-zinc-400">Tidak bisa dibatalkan.</p>
            <div className="mt-8 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDelete(null)} className="rounded-xl border border-white/10 px-4 py-2 text-sm text-zinc-300 hover:bg-white/[0.06]">
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteTask(confirmDelete);
                  setConfirmDelete(null);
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
