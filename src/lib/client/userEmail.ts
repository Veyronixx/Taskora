/**
 * Resolves the current user email for API calls (not persisted in localStorage).
 * Priority: URL ?email= → sessionStorage → PUBLIC_USER_EMAIL.
 */
export function getUserEmail(): string | null {
  if (typeof window === "undefined") return null;

  const q = new URLSearchParams(window.location.search).get("email");
  if (q) {
    const e = q.trim().toLowerCase();
    sessionStorage.setItem("taskflow-email", e);
    return e;
  }

  const stored = sessionStorage.getItem("taskflow-email");
  if (stored) return stored.trim().toLowerCase();

  const env = import.meta.env.PUBLIC_USER_EMAIL as string | undefined;
  if (env && typeof env === "string" && env.trim()) return env.trim().toLowerCase();

  return null;
}
