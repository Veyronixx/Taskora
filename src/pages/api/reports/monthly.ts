import type { APIRoute } from "astro";
import { readJsonFile } from "@/lib/server/atomicJson";
import { sanitizeEmailForFilename } from "@/lib/server/emailFilename";
import { resolveUserJsonPath } from "@/lib/server/userDataPaths";
import { requireApiSession } from "@/lib/server/requireApiSession";
import {
  normalizeAccounts,
  normalizeCategories,
  normalizePlan,
  normalizeTransactions,
  type StoredPayload,
} from "@/lib/taskState";
import { getRates } from "@/lib/server/rates";
import { buildMonthlyReportBuffer, buildYearlyReportBuffer, monthlyReportFilename, yearlyReportFilename } from "@/lib/server/monthlyReport";

export const prerender = false;

export const GET: APIRoute = async ({ url, request }) => {
  const email = url.searchParams.get("email");
  if (!email || !sanitizeEmailForFilename(email)) {
    return new Response(JSON.stringify({ error: "Invalid email" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const denied = requireApiSession(request, email);
  if (denied) return denied;

  const now = new Date();
  const year = Number(url.searchParams.get("year")) || now.getFullYear();
  const month = Number(url.searchParams.get("month")) || now.getMonth() + 1;

  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    return new Response(JSON.stringify({ error: "Invalid year" }), { status: 400 });
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return new Response(JSON.stringify({ error: "Invalid month" }), { status: 400 });
  }

  const filePath = resolveUserJsonPath(email);
  if (!filePath) {
    return new Response(JSON.stringify({ error: "Invalid email" }), { status: 400 });
  }

  const data = (await readJsonFile(filePath)) as StoredPayload | null;

  const base = {
    year,
    transactions: normalizeTransactions(data?.transactions),
    categories: normalizeCategories(data?.categories),
    accounts: normalizeAccounts(data?.accounts),
    plan: normalizePlan(data?.plan),
    rates: await getRates(),
  };
  // ?scope=year downloads the whole year instead of one month.
  const yearly = url.searchParams.get("scope") === "year";
  const buffer = yearly ? await buildYearlyReportBuffer(base) : await buildMonthlyReportBuffer({ ...base, month });
  const filename = yearly ? yearlyReportFilename(year) : monthlyReportFilename(year, month);

  return new Response(buffer, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": String(buffer.length),
    },
  });
};