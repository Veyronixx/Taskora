import type { Rates } from "@/lib/finance/plan";

// Frankfurter: free, no key, ECB reference rates (updated on working days). Only currency codes are sent.
const URL = "https://api.frankfurter.dev/v1/latest?base=USD&symbols=IDR,EUR";
const FRESH_MS = 12 * 60 * 60 * 1000;
const RETRY_MS = 10 * 60 * 1000;

let cached: Rates | null = null;
let fetchedAt = 0;
let failedAt = 0;
let inFlight: Promise<Rates | null> | null = null;

async function fetchRates(): Promise<Rates | null> {
  try {
    const res = await fetch(URL, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`rates ${res.status}`);
    const j = (await res.json()) as { date?: string; rates?: { IDR?: number; EUR?: number } };
    const idr = Number(j.rates?.IDR);
    const eur = Number(j.rates?.EUR);
    if (!(idr > 0) || !(eur > 0)) throw new Error("rates missing");
    cached = { USD: idr, EUR: Math.round((idr / eur) * 100) / 100, date: String(j.date ?? "") };
    fetchedAt = Date.now();
    return cached;
  } catch {
    failedAt = Date.now();
    return cached; // keep serving the last good rates (possibly stale) rather than nothing
  }
}

/** Rupiah per USD/EUR, cached for 12 hours; null only if no rate has ever been fetched. */
export async function getRates(): Promise<Rates | null> {
  const now = Date.now();
  if (cached && now - fetchedAt < FRESH_MS) return cached;
  if (now - failedAt < RETRY_MS) return cached;
  inFlight ??= fetchRates().finally(() => (inFlight = null));
  return inFlight;
}
