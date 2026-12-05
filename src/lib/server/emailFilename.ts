/**
 * Sanitize email for use as a filename segment. Prevents path traversal.
 * Returns null if invalid.
 */
export function sanitizeEmailForFilename(email: string): string | null {
  const trimmed = email.trim().toLowerCase();
  if (trimmed.length < 3 || trimmed.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  if (trimmed.includes("..") || /[/\\]/.test(trimmed)) return null;
  const safe = trimmed
    .replace(/[^a-z0-9@._+-]/g, "")
    .replace(/@/g, "_at_")
    .replace(/\./g, "_dot_");
  if (!safe || safe.length > 200) return null;
  if (safe.includes("..")) return null;
  return safe;
}
