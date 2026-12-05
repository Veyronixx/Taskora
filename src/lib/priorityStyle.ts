import type { TaskPriority } from "@/types";

/** Tailwind-friendly text color for priority labels. */
export function priorityTextClass(priority: TaskPriority): string {
  switch (priority) {
    case "low":
      return "text-[#4ADE80]";
    case "medium":
      return "text-[#FBBF24]";
    case "high":
      return "text-[#F87171]";
    default:
      return "text-zinc-500";
  }
}
