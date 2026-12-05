import { useMemo } from "react";
import { parseReminderTime } from "@/lib/reminderTime";

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

/** scheme-dark + solid dark bg so native dropdown list follows dark UI (Windows/Chrome). */
const selectClass =
  "time-input-24h-select mt-1.5 w-full rounded-xl border border-white/10 bg-zinc-900 px-2 py-2.5 text-sm text-zinc-100 scheme-dark transition-all duration-200 ease-in-out focus:border-[#6f9bd8]/40 focus:outline-none focus:ring-1 focus:ring-[#6f9bd8]/40 disabled:cursor-not-allowed disabled:opacity-50";

type Props = {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  /** When true, first option is “—” and empty `value` clears the reminder. */
  allowEmpty?: boolean;
  /** Show the 24h hint line (hide if the parent already explains times). */
  showHint?: boolean;
  className?: string;
};

/**
 * 24-hour time (00:00–23:59) via two dropdowns — avoids browser 12h AM/PM UI.
 */
export function TimeInput24h({
  value,
  onChange,
  disabled,
  allowEmpty,
  showHint = true,
  className,
}: Props) {
  const empty = Boolean(allowEmpty && !value?.trim());

  const { h, m } = useMemo(() => {
    if (empty) return { h: "", m: "" };
    const p = parseReminderTime(value?.trim() || "00:00");
    if (!p) return { h: "00", m: "00" };
    return { h: String(p.h).padStart(2, "0"), m: String(p.m).padStart(2, "0") };
  }, [value, empty]);

  const setPair = (nextH: string, nextM: string) => {
    if (allowEmpty && nextH === "") {
      onChange("");
      return;
    }
    const hh = nextH.padStart(2, "0");
    const mm = (nextM || "00").padStart(2, "0");
    onChange(`${hh}:${mm}`);
  };

  return (
    <div className={["time-input-24h", className ?? ""].filter(Boolean).join(" ")}>
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className="text-xs text-zinc-500">Jam (0–23)</span>
          <select
            className={selectClass}
            disabled={disabled}
            value={h}
            onChange={(e) => {
              const v = e.target.value;
              if (allowEmpty && v === "") {
                onChange("");
                return;
              }
              setPair(v, m || "00");
            }}
            aria-label="Jam 24 jam"
          >
            {allowEmpty ? (
              <option value="">—</option>
            ) : null}
            {HOURS.map((hour) => (
              <option key={hour} value={hour}>
                {hour}
              </option>
            ))}
          </select>
        </label>
        <span className="pb-2 text-sm tabular-nums text-zinc-500" aria-hidden>
          :
        </span>
        <label className="min-w-0 flex-1">
          <span className="text-xs text-zinc-500">Menit (0–59)</span>
          <select
            className={selectClass}
            disabled={disabled || (allowEmpty && h === "")}
            value={h === "" ? "" : m}
            onChange={(e) => {
              const v = e.target.value;
              if (allowEmpty && h === "") return;
              setPair(h || "00", v);
            }}
            aria-label="Menit"
          >
            {h === "" ? (
              <option value="">—</option>
            ) : (
              MINUTES.map((minute) => (
                <option key={minute} value={minute}>
                  {minute}
                </option>
              ))
            )}
          </select>
        </label>
      </div>
      {showHint ? (
        <p className="mt-1 text-xs text-zinc-600">
          Format 24 jam — tengah malam = 00:00, siang = 13:00 dst.
        </p>
      ) : null}
    </div>
  );
}
