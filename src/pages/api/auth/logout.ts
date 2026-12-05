import type { APIRoute } from "astro";
import { buildClearCookieHeader, isSecureRequest } from "@/lib/server/session";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const secure = isSecureRequest(request);
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": buildClearCookieHeader(secure),
    },
  });
};
