import { useAppStore } from "@/store/useAppStore";
import { useStoreHydration } from "@/hooks/useStoreHydration";
import { calendarDateInTimeZone } from "@/lib/date";
import { isTaskCheckedOff } from "@/lib/taskState";
import { PROJECT_HUES } from "@/components/projects/ProjectsManager";

interface ProjectHeaderProps {
  projectId: string;
}

export function ProjectHeader({ projectId }: ProjectHeaderProps) {
  const ready = useStoreHydration();
  const projects = useAppStore((s) => s.projects);
  const tasks = useAppStore((s) => s.tasks);
  const tz = useAppStore((s) => s.notifications?.timezone?.trim() || "Asia/Jakarta");
  const idx = projects.findIndex((p) => p.id === projectId);
  const project = projects[idx];

  if (!ready) {
    return (
      <div className="animate-pulse space-y-3">
        <div className="h-4 w-24 rounded bg-white/5" />
        <div className="h-9 w-64 rounded-xl bg-white/5" />
      </div>
    );
  }

  if (!project) {
    return (
      <div>
        <h1 className="text-[28px] font-bold tracking-tight text-zinc-50">Proyek tidak ditemukan</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Mungkin sudah dihapus.{" "}
          <a href="/projects" className="text-[#b5cdf0] underline decoration-white/20 underline-offset-4 hover:decoration-[#b5cdf0]">
            Kembali ke proyek
          </a>
        </p>
      </div>
    );
  }

  const list = tasks.filter((t) => t.projectId === projectId);
  const today = calendarDateInTimeZone(tz);
  const done = list.filter((t) => t.status !== "daily" && isTaskCheckedOff(t, today)).length;
  const countable = list.filter((t) => t.status !== "daily").length;

  return (
    <header>
      <a href="/projects" className="inline-flex items-center gap-1.5 text-sm text-zinc-500 hover:text-zinc-200">
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M15 18l-6-6 6-6" />
        </svg>
        Proyek
      </a>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="flex items-center gap-3 text-[28px] font-bold leading-tight tracking-tight text-zinc-50 [font-stretch:112%] md:text-4xl">
            <span className="h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: PROJECT_HUES[Math.max(0, idx) % PROJECT_HUES.length] }} aria-hidden />
            <span className="truncate">{project.name}</span>
          </h1>
          {project.description ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">{project.description}</p> : null}
        </div>
        {countable > 0 ? (
          <p className="text-sm tabular-nums text-zinc-400">
            <span className="text-2xl font-bold text-zinc-50">{Math.round((done / countable) * 100)}%</span> · {done} dari {countable} selesai
          </p>
        ) : null}
      </div>
      <p className="mt-4 hidden text-xs text-zinc-500 [@media(hover:hover)]:block">Seret kartu antar kolom, atau pakai tombol Pindah.</p>
    </header>
  );
}
