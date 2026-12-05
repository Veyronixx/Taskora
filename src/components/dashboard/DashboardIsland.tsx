import { TaskAgenda } from "@/components/tasks/TaskAgenda";
import { useStoreHydration } from "@/hooks/useStoreHydration";

export function DashboardIsland() {
  const ready = useStoreHydration();

  if (!ready) {
    return (
      <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Memuat">
        <div className="h-10 w-64 rounded-lg bg-white/5" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 rounded-xl bg-white/[0.04]" />
            ))}
          </div>
          <div className="h-56 rounded-3xl bg-white/[0.04]" />
        </div>
      </div>
    );
  }

  return <TaskAgenda />;
}
