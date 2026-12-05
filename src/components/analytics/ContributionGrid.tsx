import { useMemo } from "react";
import { formatLocalDate, todayString } from "@/lib/date";

interface ContributionGridProps {
  completionDays: string[];
  weeks?: number;
}

export function ContributionGrid({ completionDays, weeks = 14 }: ContributionGridProps) {
  const set = useMemo(() => new Set(completionDays), [completionDays]);
  const today = todayString();

  const cols = useMemo(() => {
    const end = new Date();
    const out: { date: string; on: boolean }[][] = [];
    const total = weeks * 7;
    for (let c = 0; c < weeks; c++) {
      const col: { date: string; on: boolean }[] = [];
      for (let r = 0; r < 7; r++) {
        const back = total - 1 - (c * 7 + r);
        const d = new Date(end);
        d.setDate(d.getDate() - back);
        const key = formatLocalDate(d);
        col.push({ date: key, on: set.has(key) });
      }
      out.push(col);
    }
    return out;
  }, [set, weeks]);

  return (
    <div className="no-scrollbar overflow-x-auto">
      <div className="inline-flex flex-col gap-1.5">
        <div className="flex gap-[5px] pl-0 text-[11px] text-zinc-500">
          {cols.map((col, ci) => {
            const first = col[0].date;
            const label = first.slice(8) <= "07" ? new Date(first + "T12:00:00").toLocaleDateString("id-ID", { month: "short" }) : "";
            return (
              <span key={ci} className="w-3.5 overflow-visible whitespace-nowrap">
                {label}
              </span>
            );
          })}
        </div>
        <div className="flex gap-[5px]">
          {cols.map((col, ci) => (
            <div key={ci} className="flex flex-col gap-[5px]">
              {col.map((cell) => (
                <div
                  key={cell.date}
                  title={`${cell.date}${cell.on ? " · ada task selesai" : ""}`}
                  className={`h-3.5 w-3.5 rounded-[3px] ${cell.on ? "bg-[#e8e4d8]" : "bg-white/[0.06]"} ${cell.date === today ? "outline outline-1 outline-offset-1 outline-[#6f9bd8]" : ""}`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
