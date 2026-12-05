import { useEffect, useState } from "react";
import type { Task, TaskPriority, TaskStatus } from "@/types";
import { GlassSelect } from "@/components/ui/GlassSelect";
import { TimeInput24h } from "@/components/ui/TimeInput24h";

interface TaskModalProps {
  open: boolean;
  projectId: string;
  initial?: Task | null;
  onClose: () => void;
  onSave: (data: {
    title: string;
    status: TaskStatus;
    tag?: string;
    dueDate?: string;
    priority: TaskPriority;
    reminderTime?: string;
  }) => void;
}

const fieldClass =
  "mt-1.5 w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-zinc-100 transition-all duration-200 ease-in-out focus:border-[#6f9bd8]/40 focus:outline-none focus:ring-1 focus:ring-[#6f9bd8]/40";

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: "todo", label: "To do" },
  { value: "in_progress", label: "Dikerjakan" },
  { value: "done", label: "Selesai" },
  { value: "daily", label: "Harian" },
];

const PRIORITY_OPTIONS: { value: TaskPriority; label: string }[] = [
  { value: "low", label: "Rendah" },
  { value: "medium", label: "Sedang" },
  { value: "high", label: "Tinggi" },
];

export function TaskModal({
  open,
  projectId,
  initial,
  onClose,
  onSave,
}: TaskModalProps) {
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<TaskStatus>("todo");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [tag, setTag] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [reminderTime, setReminderTime] = useState("");

  useEffect(() => {
    if (open) {
      if (initial) {
        setTitle(initial.title);
        setStatus(initial.status);
        setPriority(initial.priority);
        setTag(initial.tag ?? "");
        setDueDate(initial.dueDate ?? "");
        setReminderTime(initial.reminderTime ?? "");
      } else {
        setTitle("");
        setStatus("todo");
        setPriority("medium");
        setTag("");
        setDueDate("");
        setReminderTime("");
      }
    }
  }, [open, initial, projectId]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Tutup"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl border border-white/10 bg-[#141b1e] p-6 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]">
        <h2 id="task-modal-title" className="text-lg font-semibold text-zinc-100">
          {initial ? "Ubah task" : "Task baru"}
        </h2>
        <div className="mt-5 space-y-4">
          <label className="block text-sm text-zinc-400">
            Judul
            <input value={title} onChange={(e) => setTitle(e.target.value)} className={fieldClass} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm text-zinc-400">
              Status
              <GlassSelect
                value={status}
                onChange={(v) => setStatus(v)}
                options={STATUS_OPTIONS}
                aria-label="Status task"
              />
            </label>
            <label className="block text-sm text-zinc-400">
              Prioritas
              <GlassSelect
                value={priority}
                onChange={(v) => setPriority(v)}
                options={PRIORITY_OPTIONS}
                aria-label="Prioritas task"
              />
            </label>
          </div>
          <label className="block text-sm text-zinc-400">
            Label (opsional)
            <input value={tag} onChange={(e) => setTag(e.target.value)} className={fieldClass} />
          </label>
          <label className="block text-sm text-zinc-400">
            Tenggat (opsional)
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className={fieldClass}
            />
          </label>
          <div className="block text-sm text-zinc-400">
            Pengingat harian (opsional)
            <TimeInput24h
              allowEmpty
              showHint={false}
              value={reminderTime}
              onChange={setReminderTime}
              className="mt-0.5"
            />
            <span className="mt-1 block text-xs font-normal text-zinc-600">
              Format 24 jam. Mengikuti zona waktu di Akun, Notifikasi. Dikirim sekali sehari selama task belum selesai.
            </span>
          </div>
        </div>
        <div className="mt-8 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-zinc-300 transition-all duration-200 ease-in-out hover:bg-white/10"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              if (!title.trim()) return;
              onSave({
                title: title.trim(),
                status,
                priority,
                tag: tag.trim() || undefined,
                dueDate: dueDate || undefined,
                reminderTime: reminderTime.trim() || undefined,
              });
              onClose();
            }}
            className="rounded-xl border border-[#e8e4d8] bg-[#e8e4d8] px-4 py-2 text-sm font-semibold text-[#0d1113] transition-colors duration-150 hover:bg-[#f4f1ea] active:bg-[#d4cfc2]"
          >
            Simpan
          </button>
        </div>
      </div>
    </div>
  );
}
