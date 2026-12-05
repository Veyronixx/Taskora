import { useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { AccountModal } from "./AccountModal";

function initials(displayName: string, email: string | null): string {
  const s = displayName.trim();
  if (s.length > 0) {
    const parts = s.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase().slice(0, 2);
    }
    return s.slice(0, 2).toUpperCase();
  }
  if (email && email.length > 0) return email[0]!.toUpperCase();
  return "U";
}

const wrapClass =
  "flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 transition-colors duration-150 hover:bg-white/[0.05]";

const avatarClass =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-xs font-medium text-[#b5cdf0]";

export function AccountProfileSection({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const email = useAppStore((s) => s.email);
  const displayName = useAppStore((s) => s.profile.displayName);
  const label = displayName.trim() || "Kamu";
  const sub = email ?? "Profil lokal";

  return (
    <>
      {compact ? (
        <button type="button" className={avatarClass} aria-label="Akun dan pengaturan" onClick={() => setOpen(true)}>
          {initials(displayName, email)}
        </button>
      ) : (
        <button type="button" className={wrapClass} onClick={() => setOpen(true)}>
          <div className={avatarClass} aria-hidden>
            {initials(displayName, email)}
          </div>
          <div className="min-w-0 text-left">
            <p className="truncate text-sm font-medium text-zinc-100">{label}</p>
            <p className="truncate text-xs text-zinc-400">{sub}</p>
          </div>
          <svg className="ml-auto h-4 w-4 shrink-0 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
          </svg>
        </button>
      )}
      <AccountModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
