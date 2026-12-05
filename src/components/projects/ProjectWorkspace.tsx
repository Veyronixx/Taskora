import { useEffect, useState } from "react";
import { ProjectHeader } from "@/components/projects/ProjectHeader";
import { ProjectTaskPanel } from "@/components/projects/ProjectTaskPanel";

export function ProjectWorkspace() {
  const [projectId, setProjectId] = useState<string | null>(null);

  useEffect(() => {
    const read = () => {
      const params = new URLSearchParams(window.location.search);
      setProjectId(params.get("id"));
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  if (projectId === null) {
    return (
      <div className="animate-pulse space-y-8">
        <div className="h-28 rounded-2xl bg-white/5" />
        <div className="h-52 rounded-2xl bg-white/5" />
      </div>
    );
  }

  if (!projectId) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-zinc-100">Proyek tidak dipilih</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Buka proyek dari halaman{" "}
          <a
            href="/projects"
            className="text-[#b5cdf0] underline underline-offset-2 transition-colors hover:text-[#dbe7f8]"
          >
            Proyek
          </a>{" "}
          .
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ProjectHeader projectId={projectId} />
      <ProjectTaskPanel projectId={projectId} />
    </div>
  );
}
