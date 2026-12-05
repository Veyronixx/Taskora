import { defineMiddleware } from "astro/middleware";
import { isAuthEnabled } from "@/lib/server/authEnv";
import { getCookie, verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/server/session";

/** Skip auth redirect for APIs, assets, Vite internals, and the login page. */
function shouldSkipAuthGate(pathname: string): boolean {
  if (pathname.startsWith("/api") || pathname === "/login" || pathname === "/register") return true;
  if (pathname === "/privacy" || pathname === "/terms") return true;
  if (pathname.startsWith("/_") || pathname.startsWith("/@")) return true;
  if (/\.[a-zA-Z0-9]{1,12}$/.test(pathname)) return true;
  return false;
}

/**
 * Require a valid session cookie before serving HTML app routes.
 * Fixes redirect not firing when client JS read wrong env or ran too late.
 */
export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;

  if (shouldSkipAuthGate(pathname)) {
    return next();
  }

  if (!isAuthEnabled()) {
    // Fail closed: never serve app pages without login configured.
    return new Response("Authentication is not configured. Set TASKORA_PASSWORD, SESSION_SECRET and ALLOWED_EMAILS.", { status: 503 });
  }

  const raw = getCookie(context.request, SESSION_COOKIE_NAME);
  const session = raw ? verifySessionToken(raw) : null;
  if (!session) {
    return Response.redirect(new URL("/login", context.url), 302);
  }

  return next();
});
