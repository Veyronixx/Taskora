import type { APIRoute } from "astro";
import { isAuthEnabled } from "@/lib/server/authEnv";
import { getCookie, verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/server/session";

export const prerender = false;

/**
 * Public endpoint: tells the client whether server auth is configured and whether
 * the current request has a valid session (so the app can redirect to /login).
 */
export const GET: APIRoute = async ({ request }) => {
  const authRequired = isAuthEnabled();

  if (!authRequired) {
    return new Response(
      JSON.stringify({
        authRequired: false,
        loggedIn: false,
        email: null as string | null,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }

  const raw = getCookie(request, SESSION_COOKIE_NAME);
  const session = raw ? verifySessionToken(raw) : null;

  return new Response(
    JSON.stringify({
      authRequired: true,
      loggedIn: !!session,
      email: session?.email ?? null,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
};
