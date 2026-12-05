import type { APIRoute } from "astro";
import { getRates } from "@/lib/server/rates";

export const prerender = false;

/** GET /api/rates → { USD, EUR, date } in Rupiah per unit, or 503 when no rate is available yet. */
export const GET: APIRoute = async () => {
  const rates = await getRates();
  if (!rates) return Response.json({ error: "Kurs belum tersedia" }, { status: 503 });
  return Response.json(rates, { headers: { "Cache-Control": "private, max-age=3600" } });
};
