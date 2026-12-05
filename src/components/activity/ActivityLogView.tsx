import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useStoreHydration } from "@/hooks/useStoreHydration";
import { useAppStore } from "@/store/useAppStore";
import type { ActivityLogEntry } from "@/types";

const actionLabel: Record<ActivityLogEntry["action"], string> = {
  task_created: "Dibuat",
  task_updated: "Diubah",
  task_deleted: "Dihapus",
};

const ghostBtn =
  "inline-flex shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-300 transition-all duration-200 ease-in-out hover:border-white/15 hover:bg-white/10 hover:text-zinc-100 disabled:opacity-40";
const dangerBtn =
  "inline-flex shrink-0 items-center justify-center rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-200/90 transition-colors hover:border-red-500/40 hover:bg-red-500/20 disabled:opacity-40";

function DeleteConfirmModal({
  open,
  onClose,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    if (!open || typeof document === "undefined") return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4" role="presentation">
      <div className="absolute inset-0 bg-black/70" aria-hidden onMouseDown={onClose} />
      <div
        className="relative z-[101] w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl border border-white/10 bg-[#141b1e] p-6 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="activity-delete-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id="activity-delete-title" className="text-lg font-semibold text-zinc-100">
          Hapus log aktivitas
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-zinc-400">
          Hapus log aktivitas yang dipilih?
          <br />
          <span className="text-zinc-500">Tidak bisa dibatalkan.</span>
        </p>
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
            Hapus
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export const ActivityLogView = memo(function ActivityLogView() {
  const ready = useStoreHydration();
  const activityLog = useAppStore((s) => s.activityLog);
  const projects = useAppStore((s) => s.projects);
  const removeActivityLogEntries = useAppStore((s) => s.removeActivityLogEntries);

  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);

  const projectName = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of projects) m.set(p.id, p.name);
    return m;
  }, [projects]);

  const rows = useMemo(() => [...activityLog].sort((a, b) => b.at - a.at), [activityLog]);

  const ids = useMemo(() => rows.map((r) => r.id), [rows]);

  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    setSelected(new Set(ids));
  }, [ids]);

  const clearSelection = useCallback(() => {
    setSelected(new Set());
  }, []);

  const runDelete = useCallback(() => {
    const list = [...selected];
    if (list.length === 0) return;
    removeActivityLogEntries(list);
    setSelected(new Set());
  }, [selected, removeActivityLogEntries]);

  useEffect(() => {
    setSelected((prev) => {
      const idSet = new Set(ids);
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (idSet.has(id)) next.add(id);
        else changed = true;
      }
      if (next.size !== prev.size) changed = true;
      return changed ? next : prev;
    });
  }, [ids]);

  const [selecting, setSelecting] = useState(false);

  const days = useMemo(() => {
    const out: { key: string; label: string; rows: ActivityLogEntry[] }[] = [];
    const todayKey = new Date().toDateString();
    const yKey = new Date(Date.now() - 864e5).toDateString();
    for (const e of rows) {
      const d = new Date(e.at);
      const key = d.toDateString();
      let g = out[out.length - 1];
      if (!g || g.key !== key) {
        const label = key === todayKey ? "Hari ini" : key === yKey ? "Kemarin" : d.toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short" });
        g = { key, label, rows: [] };
        out.push(g);
      }
      g.rows.push(e);
    }
    return out;
  }, [rows]);

  if (!ready) {
    return (
      <div className="animate-pulse space-y-3">
        <div className="h-10 w-48 rounded-lg bg-white/5" />
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-16 rounded-2xl bg-white/[0.04]" />
        ))}
      </div>
    );
  }

  const dot: Record<ActivityLogEntry["action"], string> = {
    task_created: "bg-[#5cb98a]",
    task_updated: "bg-[#6f9bd8]",
    task_deleted: "bg-[#e0675d]",
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-zinc-50 [font-stretch:112%] md:text-4xl">Aktivitas</h1>
          <p className="mt-2 text-sm text-zinc-500">Semua task yang dibuat, diubah, atau dihapus, terbaru di atas.</p>
        </div>
        {rows.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {selecting ? (
              <>
                <span className="text-sm tabular-nums text-zinc-400">{selected.size} selected</span>
                <button type="button" className={ghostBtn} onClick={selectAll}>Pilih semua</button>
                <button type="button" className={dangerBtn} disabled={selected.size === 0} onClick={() => setConfirmOpen(true)}>Hapus</button>
                <button type="button" className={ghostBtn} onClick={() => { clearSelection(); setSelecting(false); }}>Selesai</button>
              </>
            ) : (
              <button type="button" className={ghostBtn} onClick={() => setSelecting(true)}>Pilih</button>
            )}
          </div>
        ) : null}
      </header>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 px-6 py-14 text-center">
          <p className="text-sm font-medium text-zinc-200">Belum ada aktivitas</p>
          <p className="mt-1 text-sm text-zinc-500">Buat, ubah, atau selesaikan task, nanti muncul di sini.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {days.map((g) => (
            <section key={g.key} aria-label={g.label}>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-zinc-400">{g.label}</h2>
              <ol className="relative ml-1.5 border-l border-white/[0.08]">
                {g.rows.map((e) => (
                  <li key={e.id} className="relative pb-5 pl-6 last:pb-0">
                    <span className={`absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-[#0d1113] ${dot[e.action]}`} aria-hidden />
                    <div className="flex items-start gap-3">
                      {selecting ? (
                        <input
                          type="checkbox"
                          checked={selected.has(e.id)}
                          onChange={() => toggle(e.id)}
                          aria-label={`Pilih log ${e.title}`}
                          className="mt-1 h-4 w-4 shrink-0 accent-[#e8e4d8]"
                        />
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-zinc-300">
                          <span className="font-medium text-zinc-500">{actionLabel[e.action]}</span>{" "}
                          <span className="font-semibold text-zinc-100">{e.title}</span>
                          <span className="text-zinc-500"> di {projectName.get(e.projectId) ?? "sebuah proyek"}</span>
                        </p>
                        {e.summary ? <p className="mt-1 text-sm leading-relaxed text-zinc-500">{e.summary}</p> : null}
                      </div>
                      <time className="shrink-0 pt-0.5 text-xs tabular-nums text-zinc-600" dateTime={new Date(e.at).toISOString()}>
                        {new Date(e.at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                      </time>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
      <DeleteConfirmModal open={confirmOpen} onClose={() => setConfirmOpen(false)} onConfirm={() => { runDelete(); setSelecting(false); }} />
    </div>
  );
});
