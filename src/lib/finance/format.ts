/** Indonesian Rupiah display: `Rp 20.000` */
export function formatIdr(n: number): string {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return "Rp 0";
  return `Rp ${v.toLocaleString("id-ID")}`;
}

/** Parse user input (digits + separators) to integer IDR amount. */
export function parseIdrInput(raw: string): number {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return 0;
  const n = parseInt(digits, 10);
  return Number.isFinite(n) ? n : 0;
}

/** Format while typing: `20.000` style (no Rp prefix in field). */
export function formatIdrTyping(raw: string): string {
  const n = parseIdrInput(raw);
  if (n === 0 && !raw.replace(/\D/g, "")) return "";
  return n.toLocaleString("id-ID");
}

/** Chart Y-axis: grouped integer, no `Rp` prefix or unit suffixes. */
export function formatIdrAxisTick(value: number): string {
  const v = Math.round(Number(value));
  if (!Number.isFinite(v)) return "0";
  return new Intl.NumberFormat("id-ID").format(v);
}

/** @deprecated legacy USD helper */
export function formatUsd(n: number): string {
  return formatIdr(n);
}