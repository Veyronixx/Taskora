import { useEffect, useState } from "react";
import type { Project } from "@/types";

interface ProjectModalProps {
  open: boolean;
  initial?: Project | null;
  onClose: () => void;
  onSave: (name: string, description: string) => void;
}

const fieldClass =
  "mt-1.5 w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 transition-all duration-200 ease-in-out focus:border-[#6f9bd8]/40 focus:outline-none focus:ring-1 focus:ring-[#6f9bd8]/40";

export function ProjectModal({ open, initial, onClose, onSave }: ProjectModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (open) {
      setName(initial?.name ?? "");
      setDescription(initial?.description ?? "");
    }
  }, [open, initial]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Tutup"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl border border-white/10 bg-[#141b1e] p-6 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]">
        <h2 id="project-modal-title" className="text-lg font-semibold text-zinc-100">
          {initial ? "Ubah proyek" : "Proyek baru"}
        </h2>
        <div className="mt-5 space-y-4">
          <label className="block text-sm text-zinc-400">
            Nama
            <input value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />
          </label>
          <label className="block text-sm text-zinc-400">
            Deskripsi
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className={`${fieldClass} resize-none`}
            />
          </label>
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
              if (!name.trim()) return;
              onSave(name.trim(), description);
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
