import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

export type GlassSelectOption<T extends string = string> = {
  value: T;
  label: string;
};

const triggerBase =
  "flex w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left text-sm text-zinc-300 transition-colors duration-150 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50";

const menuBase =
  "flex max-h-60 flex-col gap-0.5 overflow-y-auto rounded-xl border border-white/10 bg-[#182024] p-1 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.7)]";

const itemBase =
  "w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm text-zinc-300 transition-colors duration-150 hover:bg-white/10 hover:text-white";

const itemSelected = "bg-white/10 text-white";

type GlassSelectProps<T extends string> = {
  value: T;
  onChange: (value: T) => void;
  options: GlassSelectOption<T>[];
  disabled?: boolean;
  /** Extra classes on the outer wrapper (e.g. min-w) */
  className?: string;
  id?: string;
  "aria-label"?: string;
};

export function GlassSelect<T extends string>({
  value,
  onChange,
  options,
  disabled = false,
  className = "",
  id,
  "aria-label": ariaLabel,
}: GlassSelectProps<T>) {
  const autoId = useId();
  const listboxId = id ?? `glass-select-${autoId}`;
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 0 });

  const selected = options.find((o) => o.value === value);
  const label = selected?.label ?? "—";

  const updatePos = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({
      top: r.bottom + 4,
      left: r.left,
      width: r.width,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePos();
  }, [open, updatePos, options.length, value]);

  useEffect(() => {
    if (!open) return;
    const onScroll = () => updatePos();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open, updatePos]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t)) return;
      if (menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const menu =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            id={`${listboxId}-listbox`}
            role="listbox"
            className={`fixed z-[100] ${menuBase}`}
            style={{
              top: pos.top,
              left: pos.left,
              width: Math.max(pos.width, 160),
            }}
          >
            {options.map((opt) => {
              const isActive = opt.value === value;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  className={`${itemBase} ${isActive ? itemSelected : ""}`}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        id={listboxId}
        className={triggerBase}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${listboxId}-listbox`}
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen((o) => !o)}
      >
        <span className="min-w-0 truncate">{label}</span>
        <svg
          className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          aria-hidden
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {menu}
    </div>
  );
}
