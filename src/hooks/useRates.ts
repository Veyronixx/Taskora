import { useEffect, useState } from "react";
import type { Rates } from "@/lib/finance/plan";

let loading: Promise<Rates | null> | null = null;

/** Today's USD/EUR → IDR rates from /api/rates, fetched once per page session; null until loaded or if unavailable. */
export function useRates(): Rates | null {
  const [rates, setRates] = useState<Rates | null>(null);
  useEffect(() => {
    let alive = true;
    loading ??= fetch("/api/rates", { credentials: "include" })
      .then((r) => (r.ok ? (r.json() as Promise<Rates>) : null))
      .catch(() => null);
    void loading.then((r) => alive && setRates(r));
    return () => {
      alive = false;
    };
  }, []);
  return rates;
}
