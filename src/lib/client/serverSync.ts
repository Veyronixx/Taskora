import { useAppStore } from "@/store/useAppStore";
import { sliceToStored, type StoredPayload } from "@/lib/taskState";

const DEBOUNCE_MS = 300;

let lastSentSignature = "";
let timer: ReturnType<typeof setTimeout> | null = null;
let unsubscribe: (() => void) | null = null;
/** Transaction ids this tab has loaded or saved; the server keeps any others (e.g. from the Shortcut). */
let knownTxIds = new Set<string>();

/** POST the payload; on success remember what was sent. Returns whether the save succeeded. */
async function postSave(email: string, payload: StoredPayload, sig: string): Promise<boolean> {
  const current = new Set((payload.transactions ?? []).map((t) => t.id));
  const deletedTransactionIds = [...knownTxIds].filter((id) => !current.has(id));
  const res = await fetch("/api/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, data: payload, deletedTransactionIds }),
  });
  if (!res.ok) return false;
  lastSentSignature = sig;
  knownTxIds = current;
  const out = (await res.json().catch(() => null)) as { refresh?: boolean } | null;
  if (out?.refresh) void refreshFromServer();
  return true;
}

async function flushSave(): Promise<void> {
  timer = null;
  const state = useAppStore.getState();
  if (!state.initialized || !state.email) return;

  const payload = sliceToStored({
    projects: state.projects,
    tasks: state.tasks,
    completionHistory: state.completionHistory,
    lastResetDate: state.lastResetDate,
    profile: state.profile,
    notifications: state.notifications,
    activityLog: state.activityLog,
    transactions: state.transactions,
    categories: state.categories,
    accounts: state.accounts,
    plan: state.plan,
  });
  const sig = JSON.stringify(payload);
  if (sig === lastSentSignature) return;

  try {
    await postSave(state.email, payload, sig);
  } catch {
    /* retry on next change */
  }
}

function scheduleSave(): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    void flushSave();
  }, DEBOUNCE_MS);
}

/** Call after loading from server so the first subscribe does not duplicate-save. */
export function hydrateLastSent(payload: StoredPayload): void {
  lastSentSignature = JSON.stringify(payload);
  knownTxIds = new Set((payload.transactions ?? []).map((t) => t.id));
}

export async function flushSaveNow(): Promise<boolean> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  const state = useAppStore.getState();
  if (!state.initialized || !state.email) return false;

  const payload = sliceToStored({
    projects: state.projects,
    tasks: state.tasks,
    completionHistory: state.completionHistory,
    lastResetDate: state.lastResetDate,
    profile: state.profile,
    notifications: state.notifications,
    activityLog: state.activityLog,
    transactions: state.transactions,
    categories: state.categories,
    accounts: state.accounts,
    plan: state.plan,
  });
  const sig = JSON.stringify(payload);
  if (sig === lastSentSignature) return true;

  try {
    if (await postSave(state.email, payload, sig)) return true;
  } catch {
    /* ignored */
  }
  return false;
}

let lastRefresh = 0;

/**
 * Pull the latest server copy (e.g. transactions posted by the iPhone Shortcut) into the store.
 * Local pending edits are flushed first so they are not lost, and the stale tab can no longer
 * overwrite entries that arrived while it sat in the background.
 */
export async function refreshFromServer(): Promise<void> {
  const email = useAppStore.getState().email;
  if (!email || Date.now() - lastRefresh < 5000) return;
  lastRefresh = Date.now();
  // Only a pending debounced edit is pushed; an idle stale tab must not re-save its old copy.
  if (timer) await flushSaveNow();
  try {
    const res = await fetch(`/api/load?email=${encodeURIComponent(email)}`, { credentials: "include" });
    if (!res.ok) return;
    const data = (await res.json()) as StoredPayload;
    hydrateLastSent(data);
    useAppStore.getState().hydrateFromServer(data, email);
  } catch {
    /* offline: keep local state */
  }
}

function onVisible(): void {
  if (document.visibilityState === "visible") void refreshFromServer();
}

/** Subscribe to store changes and debounce-save to the server. */
export function startServerSync(): void {
  if (unsubscribe) return;
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", onVisible);
  unsubscribe = useAppStore.subscribe(() => {
    const state = useAppStore.getState();
    if (!state.initialized || !state.email) return;
    scheduleSave();
  });
}

export function stopServerSync(): void {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  unsubscribe?.();
  unsubscribe = null;
  document.removeEventListener("visibilitychange", onVisible);
  window.removeEventListener("focus", onVisible);
}
