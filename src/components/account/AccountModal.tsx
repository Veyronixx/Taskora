import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAppStore } from "@/store/useAppStore";
import { flushSaveNow } from "@/lib/client/serverSync";
import { DEFAULT_DAILY_REMINDER_TIME, DEFAULT_DUE_REMINDER_TIME } from "@/lib/reminderTime";
import { TimeInput24h } from "@/components/ui/TimeInput24h";
import { GlassSelect } from "@/components/ui/GlassSelect";

type Tab = "profile" | "notify" | "more";

interface AuthStatus {
  authRequired: boolean;
  loggedIn: boolean;
  email: string | null;
}

const fieldClass =
  "mt-1.5 w-full rounded-xl border border-white/10 bg-[#0a0e10] px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-[#6f9bd8]/60 focus:outline-none focus:ring-1 focus:ring-[#6f9bd8]/40 disabled:opacity-50";
const primaryBtn =
  "inline-flex items-center justify-center rounded-xl bg-[#e8e4d8] px-4 py-2.5 text-sm font-semibold text-[#0d1113] transition-colors duration-150 hover:bg-[#f4f1ea] active:bg-[#d4cfc2] disabled:opacity-50";
const ghostBtn =
  "inline-flex items-center justify-center rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-zinc-100";
const dangerBtn =
  "inline-flex items-center justify-center rounded-xl border border-[#e0675d]/30 bg-[#e0675d]/10 px-4 py-2.5 text-sm font-medium text-[#f2a69f] transition-colors hover:border-[#e0675d]/50 hover:bg-[#e0675d]/20";

const TIMEZONES = [
  { value: "Asia/Jakarta", label: "WIB · Asia/Jakarta" },
  { value: "Asia/Makassar", label: "WITA · Asia/Makassar" },
  { value: "Asia/Jayapura", label: "WIT · Asia/Jayapura" },
];

const TABS: { value: Tab; label: string }[] = [
  { value: "profile", label: "Profil" },
  { value: "notify", label: "Notifikasi" },
  { value: "more", label: "Lainnya" },
];

function initials(displayName: string, email: string | null): string {
  const s = displayName.trim();
  if (s.length > 0) {
    const parts = s.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase().slice(0, 2);
    return s.slice(0, 2).toUpperCase();
  }
  if (email && email.length > 0) return email[0]!.toUpperCase();
  return "U";
}

function Switch({ on, onChange, disabled, label }: { on: boolean; onChange: () => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors disabled:opacity-40 ${on ? "border-[#6f9bd8]/50 bg-[#6f9bd8]/40" : "border-white/10 bg-white/5"}`}
    >
      <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-[#e8e4d8] shadow-[0_1px_3px_rgba(0,0,0,0.5)] transition-[left] ${on ? "left-5" : "left-0.5"}`} />
    </button>
  );
}

function Group({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#0f1518] p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-zinc-100">{title}</p>
          {hint ? <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{hint}</p> : null}
        </div>
        {action}
      </div>
      {children ? <div className="mt-3 space-y-3">{children}</div> : null}
    </div>
  );
}

const Saved = ({ show }: { show: boolean }) =>
  show ? (
    <span className="inline-flex items-center gap-1.5 text-sm text-[#5cb98a]" role="status">
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
      Tersimpan
    </span>
  ) : null;

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
}

export function AccountModal({ open, onClose }: AccountModalProps) {
  const storeEmail = useAppStore((s) => s.email);
  const profile = useAppStore((s) => s.profile);
  const notifications = useAppStore((s) => s.notifications);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const updateNotifications = useAppStore((s) => s.updateNotifications);
  const resetAllTasks = useAppStore((s) => s.resetAllTasks);

  const [tab, setTab] = useState<Tab>("profile");
  const [auth, setAuth] = useState<AuthStatus>({ authRequired: false, loggedIn: false, email: null });
  const [nameDraft, setNameDraft] = useState("");
  const [notifDraft, setNotifDraft] = useState({
    enabled: false,
    notifyTelegram: false,
    notifyDiscord: false,
    telegramChatId: "",
    discordWebhookUrl: "",
    discordUserId: "",
    timezone: "Asia/Jakarta",
    dailyReminderTime: DEFAULT_DAILY_REMINDER_TIME,
    dueReminderTime: DEFAULT_DUE_REMINDER_TIME,
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [resetTasksConfirmOpen, setResetTasksConfirmOpen] = useState(false);
  const [resettingTasks, setResettingTasks] = useState(false);
  const [shortcutToken, setShortcutToken] = useState<string | null>(null);
  const [regeneratingToken, setRegeneratingToken] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [tokenCopied, setTokenCopied] = useState(false);

  useEffect(() => {
    if (open) setTab("profile");
    else {
      setResetTasksConfirmOpen(false);
      setShortcutToken(null);
      setTokenError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/status", { credentials: "include" });
        const j = (await res.json()) as AuthStatus;
        if (!cancelled) setAuth(j);
      } catch {
        if (!cancelled) setAuth({ authRequired: false, loggedIn: false, email: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setNameDraft(profile.displayName);
    setNotifDraft({
      enabled: notifications.enabled,
      notifyTelegram: notifications.notifyTelegram,
      notifyDiscord: notifications.notifyDiscord,
      telegramChatId: notifications.telegramChatId ?? (notifications.type === "telegram" ? notifications.target : ""),
      discordWebhookUrl: notifications.discordWebhookUrl ?? (notifications.type === "discord" ? notifications.target : ""),
      discordUserId: notifications.discordUserId ?? "",
      timezone: notifications.timezone || "Asia/Jakarta",
      dailyReminderTime: notifications.dailyReminderTime ?? DEFAULT_DAILY_REMINDER_TIME,
      dueReminderTime: notifications.dueReminderTime ?? DEFAULT_DUE_REMINDER_TIME,
    });
    setProfileSaved(false);
    setSettingsSaved(false);
  }, [
    open,
    profile.displayName,
    notifications.enabled,
    notifications.notifyTelegram,
    notifications.notifyDiscord,
    notifications.type,
    notifications.target,
    notifications.telegramChatId,
    notifications.discordWebhookUrl,
    notifications.discordUserId,
    notifications.timezone,
    notifications.dailyReminderTime,
    notifications.dueReminderTime,
  ]);

  const emailDisplay = auth.authRequired ? auth.email ?? storeEmail ?? "—" : storeEmail ?? "—";

  const close = useCallback(() => onClose(), [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  useEffect(() => {
    if (!open || typeof document === "undefined") return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const saveProfile = async () => {
    setSavingProfile(true);
    setProfileSaved(false);
    setSaveError(false);
    updateProfile({ displayName: nameDraft });
    const ok = await flushSaveNow();
    setSavingProfile(false);
    setSaveError(!ok);
    if (ok) {
      setProfileSaved(true);
      window.setTimeout(() => setProfileSaved(false), 2200);
    }
  };

  const saveSettings = async () => {
    setSavingSettings(true);
    setSettingsSaved(false);
    setSaveError(false);
    updateNotifications({
      enabled: notifDraft.enabled,
      notifyTelegram: notifDraft.notifyTelegram,
      notifyDiscord: notifDraft.notifyDiscord,
      telegramChatId: notifDraft.telegramChatId.trim(),
      discordWebhookUrl: notifDraft.discordWebhookUrl.trim(),
      discordUserId: notifDraft.discordUserId.trim(),
      timezone: notifDraft.timezone.trim() || "Asia/Jakarta",
      dailyReminderTime: notifDraft.dailyReminderTime,
      dueReminderTime: notifDraft.dueReminderTime,
    });
    const ok = await flushSaveNow();
    setSavingSettings(false);
    setSaveError(!ok);
    if (ok) {
      setSettingsSaved(true);
      window.setTimeout(() => setSettingsSaved(false), 2200);
    }
  };

  const regenerateShortcutToken = async () => {
    setRegeneratingToken(true);
    setTokenError(null);
    try {
      const res = await fetch("/api/account/regenerate-shortcut-token", { method: "POST", credentials: "include" });
      const data = await res.json();
      if (res.ok) setShortcutToken(data.shortcutToken);
      else setTokenError(data.error || "Gagal membuat token baru.");
    } catch {
      setTokenError("Tidak bisa terhubung ke server.");
    } finally {
      setRegeneratingToken(false);
    }
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } catch {
      /* still redirect */
    }
    sessionStorage.removeItem("taskflow-email");
    window.location.href = "/login";
  };

  if (!open || typeof document === "undefined") return null;

  const av = initials(nameDraft || profile.displayName, storeEmail);
  const tzOptions = TIMEZONES.some((t) => t.value === notifDraft.timezone)
    ? TIMEZONES
    : [...TIMEZONES, { value: notifDraft.timezone, label: notifDraft.timezone }];
  const off = !notifDraft.enabled;

  const modal = (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4" role="presentation">
      <div
        className="absolute inset-0 bg-black/70"
        aria-hidden
        onMouseDown={(e) => {
          e.preventDefault();
          close();
        }}
      />
      <div
        className="relative z-50 flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#141b1e] shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-modal-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center gap-4 px-6 pb-4 pt-6">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#e8e4d8] text-base font-bold text-[#0d1113]" aria-hidden>
            {av}
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="account-modal-title" className="truncate text-lg font-semibold text-zinc-50">
              {profile.displayName.trim() || "Akun"}
            </h2>
            <p className="truncate text-sm text-zinc-500">{emailDisplay}</p>
          </div>
          <button type="button" className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-100" aria-label="Tutup" onClick={close}>
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="mx-6 grid shrink-0 grid-cols-3 rounded-xl border border-white/10 bg-[#0a0e10] p-1" role="tablist" aria-label="Bagian akun">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={tab === t.value}
              className={`rounded-lg py-2 text-sm font-semibold transition-colors ${tab === t.value ? "bg-[#e8e4d8] text-[#0d1113]" : "text-zinc-400 hover:text-zinc-100"}`}
              onClick={() => setTab(t.value)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6 pt-5">
          {saveError ? (
            <p className="mb-4 rounded-xl border border-[#e0675d]/30 bg-[#e0675d]/10 px-3.5 py-2.5 text-sm text-[#f2a69f]" role="alert">
              Gagal menyimpan ke server. Cek koneksi lalu coba lagi.
            </p>
          ) : null}

          {tab === "profile" ? (
            <div className="space-y-4">
              <label className="block text-sm text-zinc-400">
                Nama tampilan
                <input value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} className={fieldClass} placeholder="Nama kamu" />
                <span className="mt-1.5 block text-xs text-zinc-500">Inisialnya dipakai sebagai avatar.</span>
              </label>
              <label className="block text-sm text-zinc-400">
                Email
                <input readOnly value={emailDisplay} className={`${fieldClass} cursor-not-allowed text-zinc-400`} />
              </label>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button type="button" className={primaryBtn} disabled={savingProfile} onClick={() => void saveProfile()}>
                  {savingProfile ? "Menyimpan…" : "Simpan profil"}
                </button>
                <Saved show={profileSaved} />
              </div>
            </div>
          ) : null}

          {tab === "notify" ? (
            <div className="space-y-3">
              <Group
                title="Notifikasi aktif"
                hint="Pengingat task, tagihan, dan salinan tiap transaksi."
                action={<Switch label="Notifikasi aktif" on={notifDraft.enabled} onChange={() => setNotifDraft((d) => ({ ...d, enabled: !d.enabled }))} />}
              />

              <Group
                title="Telegram"
                action={<Switch label="Telegram" on={notifDraft.notifyTelegram} disabled={off} onChange={() => setNotifDraft((d) => ({ ...d, notifyTelegram: !d.notifyTelegram }))} />}
              >
                {notifDraft.notifyTelegram ? (
                  <>
                    <label className="block text-sm text-zinc-400">
                      Chat ID
                      <input
                        value={notifDraft.telegramChatId}
                        onChange={(e) => setNotifDraft((d) => ({ ...d, telegramChatId: e.target.value }))}
                        className={fieldClass}
                        placeholder="mis. 123456789"
                        inputMode="numeric"
                        disabled={off}
                      />
                    </label>
                    {import.meta.env.PUBLIC_TELEGRAM_BOT_USERNAME ? (
                      <a
                        href={`https://t.me/${import.meta.env.PUBLIC_TELEGRAM_BOT_USERNAME}?start=getchatid`}
                        target="_blank"
                        rel="noreferrer"
                        className={`${ghostBtn} w-full`}
                      >
                        Buka bot Telegram untuk ambil Chat ID
                      </a>
                    ) : null}
                    <p className="text-xs leading-relaxed text-zinc-500">Tekan Start di bot, lalu salin Chat ID yang dibalas ke sini.</p>
                  </>
                ) : null}
              </Group>

              <Group
                title="Discord"
                action={<Switch label="Discord" on={notifDraft.notifyDiscord} disabled={off} onChange={() => setNotifDraft((d) => ({ ...d, notifyDiscord: !d.notifyDiscord }))} />}
              >
                {notifDraft.notifyDiscord ? (
                  <>
                    <label className="block text-sm text-zinc-400">
                      Webhook URL
                      <input
                        value={notifDraft.discordWebhookUrl}
                        onChange={(e) => setNotifDraft((d) => ({ ...d, discordWebhookUrl: e.target.value }))}
                        className={fieldClass}
                        placeholder="https://discord.com/api/webhooks/…"
                        disabled={off}
                        autoComplete="off"
                      />
                    </label>
                    <label className="block text-sm text-zinc-400">
                      User ID <span className="text-zinc-600">(opsional, untuk @mention)</span>
                      <input
                        value={notifDraft.discordUserId}
                        onChange={(e) => setNotifDraft((d) => ({ ...d, discordUserId: e.target.value }))}
                        className={fieldClass}
                        disabled={off}
                        autoComplete="off"
                      />
                    </label>
                    <p className="text-xs leading-relaxed text-zinc-500">
                      Webhook: pengaturan channel, Integrations, Webhooks. User ID: aktifkan Developer Mode, klik kanan profil, Copy User ID.
                    </p>
                  </>
                ) : null}
              </Group>

              <Group title="Waktu pengingat" hint="Format 24 jam, mengikuti zona waktu di bawah.">
                <label className="block text-sm text-zinc-400">
                  Zona waktu
                  <GlassSelect value={notifDraft.timezone} onChange={(v) => setNotifDraft((d) => ({ ...d, timezone: v }))} options={tzOptions} aria-label="Zona waktu" />
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="block text-sm text-zinc-400">
                    Task harian belum selesai
                    <TimeInput24h showHint={false} value={notifDraft.dailyReminderTime} onChange={(v) => setNotifDraft((d) => ({ ...d, dailyReminderTime: v }))} disabled={off} />
                  </div>
                  <div className="block text-sm text-zinc-400">
                    Jatuh tempo besok
                    <TimeInput24h showHint={false} value={notifDraft.dueReminderTime} onChange={(v) => setNotifDraft((d) => ({ ...d, dueReminderTime: v }))} disabled={off} />
                  </div>
                </div>
                <p className="text-xs text-zinc-500">"Jatuh tempo besok" juga dipakai untuk pengingat tagihan rutin di Plan.</p>
              </Group>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button type="button" className={primaryBtn} disabled={savingSettings} onClick={() => void saveSettings()}>
                  {savingSettings ? "Menyimpan…" : "Simpan notifikasi"}
                </button>
                <Saved show={settingsSaved} />
              </div>
            </div>
          ) : null}

          {tab === "more" ? (
            <div className="space-y-3">
              {auth.authRequired && auth.loggedIn ? (
                <Group title="Token Shortcut iPhone" hint="Membuat token baru langsung mematikan token lama. Shortcut harus diperbarui dengan token baru.">
                  <button type="button" className={ghostBtn} disabled={regeneratingToken} onClick={() => void regenerateShortcutToken()}>
                    {regeneratingToken ? "Membuat…" : shortcutToken ? "Buat ulang token" : "Buat token baru"}
                  </button>
                  {tokenError ? <p className="text-sm text-[#f2a69f]">{tokenError}</p> : null}
                  {shortcutToken ? (
                    <div className="rounded-xl border border-white/10 bg-[#0a0e10] p-3">
                      <code className="block break-all rounded-lg bg-white/5 px-3 py-2 font-mono text-xs text-[#b5cdf0]">{shortcutToken}</code>
                      <p className="mt-2 text-xs leading-relaxed text-[#f2a69f]">Simpan sekarang. Token ini tidak ditampilkan lagi setelah jendela ditutup.</p>
                      <button
                        type="button"
                        className="mt-2 w-full rounded-lg border border-white/10 py-2 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.06]"
                        onClick={async () => {
                          await navigator.clipboard.writeText(shortcutToken);
                          setTokenCopied(true);
                          setTimeout(() => setTokenCopied(false), 1500);
                        }}
                      >
                        {tokenCopied ? "Tersalin" : "Salin token"}
                      </button>
                    </div>
                  ) : null}
                </Group>
              ) : null}

              <Group title="Hapus semua task" hint="Menghapus semua proyek, task, dan riwayat streak. Data keuangan dan log aktivitas tidak tersentuh.">
                <button type="button" className={dangerBtn} disabled={resettingTasks} onClick={() => setResetTasksConfirmOpen(true)}>
                  Hapus semua task
                </button>
              </Group>

              {auth.authRequired && auth.loggedIn ? (
                <button type="button" className={`${ghostBtn} mt-2 w-full`} onClick={() => void logout()}>
                  Keluar
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );

  const resetTasksConfirm = resetTasksConfirmOpen ? (
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4" role="presentation">
      <div className="absolute inset-0 bg-black/70" aria-hidden onMouseDown={() => setResetTasksConfirmOpen(false)} />
      <div
        className="relative z-[101] w-full max-w-md rounded-2xl border border-white/10 bg-[#141b1e] p-6 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reset-tasks-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id="reset-tasks-title" className="text-lg font-semibold text-zinc-100">
          Hapus semua task?
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-zinc-400">
          Semua proyek dan task akan dihapus. <span className="text-zinc-500">Tidak bisa dibatalkan.</span>
        </p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className={ghostBtn} onClick={() => setResetTasksConfirmOpen(false)}>
            Batal
          </button>
          <button
            type="button"
            className={dangerBtn}
            onClick={() => {
              setResettingTasks(true);
              resetAllTasks();
              void flushSaveNow().finally(() => {
                setResettingTasks(false);
                setResetTasksConfirmOpen(false);
              });
            }}
          >
            {resettingTasks ? "Menghapus…" : "Hapus"}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      {createPortal(modal, document.body)}
      {resetTasksConfirm ? createPortal(resetTasksConfirm, document.body) : null}
    </>
  );
}
