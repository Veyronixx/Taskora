import { useEffect, useLayoutEffect, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { hydrateLastSent, refreshFromServer, startServerSync } from "@/lib/client/serverSync";
import { getUserEmail } from "@/lib/client/userEmail";
import {
  defaultActivityLog,
  defaultNotifications,
  defaultProfile,
  emptyStoredPayload,
  storedToSlice,
  type StoredPayload,
} from "@/lib/taskState";

interface AuthStatus {
  authRequired: boolean;
  loggedIn: boolean;
  email: string | null;
}

function setEmpty(email: string | null): void {
  const empty = storedToSlice(emptyStoredPayload());
  useAppStore.setState({
    initialized: true,
    email,
    projects: empty.projects,
    tasks: empty.tasks,
    completionHistory: empty.completionHistory,
    lastResetDate: empty.lastResetDate,
    profile: defaultProfile(),
    notifications: defaultNotifications(),
    activityLog: defaultActivityLog(),
    transactions: empty.transactions,
    categories: empty.categories,
    accounts: empty.accounts,
    plan: empty.plan,
  });
}

async function loadOnce(): Promise<void> {
  let status: AuthStatus = { authRequired: false, loggedIn: false, email: null };
  try {
    const statusRes = await fetch("/api/auth/status", { credentials: "include" });
    status = (await statusRes.json()) as AuthStatus;
  } catch {
    /* treat as auth off */
  }

  if (status.authRequired && !status.loggedIn) {
    window.location.href = "/login";
    return new Promise(() => {}); // page is leaving; keep the skeleton
  }

  let email: string | null = null;
  if (status.authRequired && status.loggedIn && status.email) {
    email = status.email;
    sessionStorage.setItem("taskflow-email", email);
  } else if (!status.authRequired) {
    email = getUserEmail();
  }

  if (!email) {
    setEmpty(null);
    return;
  }

  try {
    const res = await fetch(`/api/load?email=${encodeURIComponent(email)}`, { credentials: "include" });
    if (res.status === 401 || res.status === 403) {
      window.location.href = "/login";
      return new Promise(() => {});
    }
    if (!res.ok) throw new Error(`Load failed: ${res.status}`);
    const data = (await res.json()) as StoredPayload;
    hydrateLastSent(data);
    useAppStore.getState().hydrateFromServer(data, email);
  } catch {
    setEmpty(email);
  }
  startServerSync();
}

// One load per page session. With view transitions the JS context survives navigation, so later pages
// reuse the store immediately and only refresh in the background.
let loading: Promise<void> | null = null;
// useLayoutEffect warns during server render; it only matters in the browser.
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** True after initial load from API (or empty state when no email / auth off). */
export function useStoreHydration(): boolean {
  const [ready, setReady] = useState(false);

  // Layout effect: an already-loaded store shows content before the first paint, no skeleton flash.
  useBeforePaint(() => {
    if (useAppStore.getState().initialized) setReady(true);
  }, []);

  useEffect(() => {
    if (useAppStore.getState().initialized) {
      void refreshFromServer();
      return;
    }
    let cancelled = false;
    loading ??= loadOnce();
    void loading.then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return ready;
}
