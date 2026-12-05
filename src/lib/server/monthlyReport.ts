import ExcelJS from "exceljs";
import type { Transaction, Category, Account, Plan } from "@/types";
import { renderPieChart, renderGroupedBarChart } from "@/lib/server/chartRenderer";
import { billIdr, billsTotal, formatBillAmount, type Rates } from "@/lib/finance/plan";

interface ReportInput {
  year: number;
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  /** Bills, goals and debts from the Rencana page; optional for older callers. */
  plan?: Plan;
  /** Today's USD/EUR rates for foreign-currency bills; falls back to the last Rupiah paid. */
  rates?: Rates | null;
}
interface MonthlyReportInput extends ReportInput {
  month: number;
}

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const MON = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const WEEK = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
const RP = '"Rp "#,##0;[Red]-"Rp "#,##0;"–"';
const PCT = '0%;[Red]-0%;"–"';
const DATE = "d mmm yyyy";
const FONT = "Segoe UI";

// Light paper version of the app's "Uang Kertas" palette, readable on screen and in print.
const C = { ink: "0D1113", cream: "E8E4D8", text: "1B2124", muted: "6B716B", rule: "E2DED3", band: "F7F5EF", in: "2E8A5C", out: "C0453B", warn: "B7791F" };
const fill = (hex: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb: "FF" + hex } });
const font = (o: Partial<ExcelJS.Font> = {}): Partial<ExcelJS.Font> => ({ name: FONT, size: 10, color: { argb: "FF" + C.text }, ...o });
const rule: Partial<ExcelJS.Borders> = { bottom: { style: "thin", color: { argb: "FF" + C.rule } } };
const rp = (n: number) => `Rp ${Math.round(Math.abs(n)).toLocaleString("id-ID")}`;
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Stops user text from being run as a formula when the file is opened. */
function safe(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
}

const ymOf = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;
const prevOf = (y: number, m: number) => (m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 });
const daysIn = (y: number, m: number) => new Date(y, m, 0).getDate();
const asDate = (ymd: string) => new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10)));
/** Monday = 0 … Sunday = 6. */
const weekdayOf = (ymd: string) => (asDate(ymd).getUTCDay() + 6) % 7;

function namer(categories: Category[]) {
  const byId = new Map(categories.map((c) => [c.id, c]));
  return (t: Transaction) => (t.categoryId && byId.get(t.categoryId)?.name) || t.category || "Tanpa kategori";
}

/** Income/expense for a date prefix (month or year); transfers between own accounts are left out, like the app. */
function totals(tx: Transaction[], prefix: string, catName: (t: Transaction) => string) {
  let income = 0;
  let expense = 0;
  let count = 0;
  const byCat = { income: new Map<string, number>(), expense: new Map<string, number>() };
  const byDay = new Map<string, number>();
  for (const t of tx) {
    if (!t.date.startsWith(prefix) || t.transferId) continue;
    count++;
    if (t.type === "income") income += t.amount;
    else {
      expense += t.amount;
      byDay.set(t.date, (byDay.get(t.date) ?? 0) + t.amount);
    }
    const map = byCat[t.type];
    map.set(catName(t), (map.get(catName(t)) ?? 0) + t.amount);
  }
  return { income, expense, net: income - expense, count, byCat, byDay };
}
type Totals = ReturnType<typeof totals>;

// ---------------------------------------------------------------- sheet helpers

type Cell = string | number | Date | null;
interface Col {
  name: string;
  fmt?: string;
  /** "sum" adds a total in the totals row; a string is written as the totals-row label. */
  total?: "sum" | string;
  color?: string;
  left?: boolean;
}

/** Writes a native Excel table (header, stripes, filter buttons, optional totals) and styles it. Returns the next free row. */
function table(ws: ExcelJS.Worksheet, row: number, col: number, name: string, cols: Col[], rows: Cell[][], opts: { bars?: number[]; empty?: string } = {}): number {
  const body = rows.length > 0 ? rows : [[opts.empty ?? "Tidak ada data", ...cols.slice(1).map(() => null)]];
  const withTotals = rows.length > 0 && cols.some((c) => c.total);
  ws.addTable({
    name,
    ref: ws.getCell(row, col).address,
    headerRow: true,
    totalsRow: withTotals,
    style: { theme: "TableStyleLight1", showRowStripes: true },
    columns: cols.map((c, i) => ({
      name: c.name,
      filterButton: rows.length > 1 && i === 0,
      totalsRowFunction: c.total === "sum" ? "sum" : "none",
      totalsRowLabel: c.total && c.total !== "sum" ? c.total : undefined,
      totalsRowResult: c.total === "sum" ? body.reduce((s, r) => s + (typeof r[i] === "number" ? (r[i] as number) : 0), 0) : undefined,
    })) as ExcelJS.TableColumnProperties[],
    rows: body,
  });
  const last = row + body.length + (withTotals ? 1 : 0);
  for (let r = row; r <= last; r++) {
    const isHead = r === row;
    const isTotal = withTotals && r === last;
    ws.getRow(r).height = isHead ? 22 : 19;
    cols.forEach((c, i) => {
      const cell = ws.getCell(r, col + i);
      const left = c.left ?? i === 0;
      cell.alignment = { vertical: "middle", horizontal: left ? "left" : "right", indent: left ? 1 : 0 };
      if (isHead) {
        cell.font = font({ bold: true, color: { argb: "FF" + C.cream } });
        cell.fill = fill(C.ink);
        return;
      }
      cell.font = font({ bold: isTotal, color: { argb: "FF" + (c.color && !isTotal ? c.color : C.text) } });
      cell.border = rule;
      if (isTotal) cell.fill = fill(C.band);
      if (c.fmt) cell.numFmt = c.fmt;
    });
  }
  for (const i of opts.bars ?? []) {
    if (rows.length === 0) break;
    const letter = ws.getColumn(col + i).letter;
    ws.addConditionalFormatting({
      ref: `${letter}${row + 1}:${letter}${row + rows.length}`,
      rules: [{ type: "dataBar", priority: 1, cfvo: [{ type: "num", value: 0 }, { type: "max" }], color: { argb: "FFE9A39C" } } as ExcelJS.DataBarRuleType],
    });
  }
  return last + 2;
}

function heading(ws: ExcelJS.Worksheet, row: number, col: number, text: string, sub?: string): number {
  const h = ws.getCell(row, col);
  h.value = text;
  h.font = font({ size: 12, bold: true, color: { argb: "FF" + C.ink } });
  ws.getRow(row).height = 20;
  if (!sub) return row + 1;
  const s = ws.getCell(row + 1, col);
  s.value = sub;
  s.font = font({ size: 9, color: { argb: "FF" + C.muted } });
  return row + 2;
}

function title(ws: ExcelJS.Worksheet, text: string, sub: string): number {
  ws.getCell(2, 2).value = text;
  ws.getCell(2, 2).font = font({ size: 18, bold: true, color: { argb: "FF" + C.ink } });
  ws.getRow(2).height = 28;
  ws.getCell(3, 2).value = sub;
  ws.getCell(3, 2).font = font({ color: { argb: "FF" + C.muted } });
  return 5;
}

/** "Catatan" box: one sentence per row on a cream band. */
function notes(ws: ExcelJS.Worksheet, row: number, lines: string[], width: number): number {
  row = heading(ws, row, 2, "Catatan");
  for (const line of lines) {
    ws.mergeCells(row, 2, row, 1 + width);
    const cell = ws.getCell(row, 2);
    cell.value = `•  ${line}`;
    cell.font = font({ size: 10.5 });
    cell.fill = fill(C.band);
    cell.alignment = { vertical: "middle", indent: 1, wrapText: true };
    ws.getRow(row).height = 22;
    row++;
  }
  return row + 1;
}

function sheet(wb: ExcelJS.Workbook, name: string, tab: string, widths: number[]): ExcelJS.Worksheet {
  const ws = wb.addWorksheet(name, {
    properties: { tabColor: { argb: "FF" + tab } },
    pageSetup: { orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  ws.views = [{ showGridLines: false }];
  ws.columns = widths.map((width) => ({ width }));
  return ws;
}

/** Charts are pictures (exceljs cannot write native charts), so they live on their own sheet, stacked, never over a table. */
async function chartSheet(wb: ExcelJS.Workbook, charts: (() => Promise<Buffer | null>)[]) {
  let images: Buffer[] = [];
  try {
    images = (await Promise.all(charts.map((f) => f()))).filter((b): b is Buffer => b !== null);
  } catch {
    return; // shortcut: a server without the canvas library still gets the tables, just no Grafik sheet
  }
  if (images.length === 0) return;
  const ws = sheet(wb, "Grafik", "3F6FB5", [2, 14, 14, 14, 14, 14, 14, 14, 14]);
  let row = 1;
  for (const buf of images) {
    const id = wb.addImage({ buffer: buf as unknown as ExcelJS.Buffer, extension: "png" });
    ws.addImage(id, { tl: { col: 1, row }, ext: { width: 640, height: 400 } });
    row += 22;
  }
}

function transactionsTable(ws: ExcelJS.Worksheet, name: string, list: Transaction[], catName: (t: Transaction) => string, accById: Map<string, Account>) {
  ws.views = [{ showGridLines: false, state: "frozen", ySplit: 1 }];
  table(
    ws,
    1,
    1,
    name,
    [
      { name: "Tanggal", fmt: DATE, total: "Total" },
      { name: "Jenis", left: true },
      { name: "Kategori", left: true },
      { name: "Akun", left: true },
      { name: "Judul", left: true },
      { name: "Catatan", left: true },
      { name: "Masuk", fmt: RP, total: "sum", color: C.in },
      { name: "Keluar", fmt: RP, total: "sum", color: C.out },
    ],
    list.map((t) => [
      asDate(t.date),
      t.transferId ? "Transfer" : t.type === "income" ? "Pemasukan" : "Pengeluaran",
      safe(t.transferId ? "-" : catName(t)),
      safe(accById.get(t.accountId)?.name ?? "-"),
      safe(t.title),
      safe(t.note ?? ""),
      t.type === "income" ? t.amount : null,
      t.type === "expense" ? t.amount : null,
    ]),
    { empty: "Tidak ada transaksi" },
  );
}

// ---------------------------------------------------------------- notes (insights)

function monthNotes(now: Totals, before: Totals, prevName: string, categories: Category[], plan: Plan | undefined, ym: string, rates?: Rates | null): string[] {
  const out: string[] = [];
  if (now.count === 0) return ["Belum ada transaksi di bulan ini."];
  if (before.expense > 0) {
    const d = now.expense - before.expense;
    // Category that moved the most, to explain the change.
    let mover = "";
    let moverDiff = 0;
    for (const name of new Set([...now.byCat.expense.keys(), ...before.byCat.expense.keys()])) {
      const diff = (now.byCat.expense.get(name) ?? 0) - (before.byCat.expense.get(name) ?? 0);
      if (Math.abs(diff) > Math.abs(moverDiff)) [mover, moverDiff] = [name, diff];
    }
    out.push(
      `Pengeluaran ${d >= 0 ? "naik" : "turun"} ${pct(Math.abs(d) / before.expense)} (${d >= 0 ? "+" : "−"}${rp(d)}) dibanding ${prevName}` +
        (mover ? `, paling banyak dari ${mover} (${moverDiff >= 0 ? "+" : "−"}${rp(moverDiff)}).` : "."),
    );
  }
  const top = [...now.byCat.expense.entries()].sort((a, b) => b[1] - a[1])[0];
  if (top) out.push(`Kategori terbesar: ${top[0]}, ${rp(top[1])} atau ${pct(top[1] / now.expense)} dari semua pengeluaran.`);
  const day = [...now.byDay.entries()].sort((a, b) => b[1] - a[1])[0];
  if (day) out.push(`Hari paling boros: ${WEEK[weekdayOf(day[0])]} ${+day[0].slice(8)} ${MONTHS[+day[0].slice(5, 7) - 1]}, ${rp(day[1])}.`);
  if (now.income > 0) out.push(`Tersimpan ${pct(Math.max(0, now.net) / now.income)} dari pemasukan (${now.net >= 0 ? "" : "minus "}${rp(now.net)}).`);
  const over = categories.filter((c) => c.type === "expense" && c.budget && (now.byCat.expense.get(c.name) ?? 0) > c.budget);
  if (over.length) out.push(`Lewat anggaran: ${over.map((c) => `${c.name} (lebih ${rp((now.byCat.expense.get(c.name) ?? 0) - c.budget!)})`).join(", ")}.`);
  else if (categories.some((c) => c.budget)) out.push("Semua anggaran kategori masih aman.");
  const unpaid = (plan?.bills ?? []).filter((b) => !b.paidMonth || b.paidMonth < ym);
  if (unpaid.length) {
    const left = billsTotal(unpaid, rates);
    out.push(`${unpaid.length} tagihan rutin belum ditandai lunas (${rp(left.idr)}${left.unknown.length ? ` + ${left.unknown.join(" + ")}` : ""}).`);
  }
  return out;
}

/** Short text for the Telegram caption (limit 1024 chars). */
export function monthlySummaryText(input: MonthlyReportInput): string {
  const { year, month, transactions, categories, plan, rates } = input;
  const catName = namer(categories);
  const p = prevOf(year, month);
  const now = totals(transactions, ymOf(year, month), catName);
  const before = totals(transactions, ymOf(p.y, p.m), catName);
  const lines = [
    `📊 Laporan ${MONTHS[month - 1]} ${year}`,
    `Masuk ${rp(now.income)} · Keluar ${rp(now.expense)}`,
    `Bersih ${now.net >= 0 ? "+" : "−"}${rp(now.net)}`,
    "",
    ...monthNotes(now, before, MONTHS[p.m - 1], categories, plan, ymOf(year, month), rates).map((l) => `• ${l}`),
  ];
  return lines.join("\n").slice(0, 1000);
}

// ---------------------------------------------------------------- monthly

export async function buildMonthlyReportBuffer(input: MonthlyReportInput): Promise<Buffer> {
  const { year, month, transactions, categories, accounts, plan, rates } = input;
  const ym = ymOf(year, month);
  const p = prevOf(year, month);
  const days = daysIn(year, month);
  const firstDay = `${ym}-01`;
  const lastDay = `${ym}-${String(days).padStart(2, "0")}`;
  const catName = namer(categories);
  const accById = new Map(accounts.map((a) => [a.id, a]));

  const now = totals(transactions, ym, catName);
  const before = totals(transactions, ymOf(p.y, p.m), catName);
  const monthTx = transactions.filter((t) => t.date.startsWith(ym)).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  const wb = new ExcelJS.Workbook();
  wb.creator = "Taskflow";
  wb.created = new Date();

  // ===== Ringkasan
  const ws = sheet(wb, "Ringkasan", C.ink, [2, 30, 18, 18, 18, 18, 18]);
  let r = title(ws, `Laporan Keuangan · ${MONTHS[month - 1]} ${year}`, `Dibandingkan dengan ${MONTHS[p.m - 1]} ${p.y}. Transfer antar akun sendiri tidak dihitung sebagai pemasukan atau pengeluaran.`);
  r = notes(ws, r, monthNotes(now, before, MONTHS[p.m - 1], categories, plan, ym, rates), 6);

  const change = (a: number, b: number) => (b === 0 ? null : (a - b) / Math.abs(b));
  r = heading(ws, r, 2, "Ringkasan");
  r = table(ws, r, 2, "Ringkasan", [{ name: "Ukuran" }, { name: "Bulan ini", fmt: RP }, { name: "Bulan lalu", fmt: RP }, { name: "Perubahan", fmt: PCT }], [
    ["Pemasukan", now.income, before.income, change(now.income, before.income)],
    ["Pengeluaran", now.expense, before.expense, change(now.expense, before.expense)],
    ["Bersih (masuk − keluar)", now.net, before.net, change(now.net, before.net)],
    ["Rata-rata keluar per hari", Math.round(now.expense / days), Math.round(before.expense / daysIn(p.y, p.m)), change(now.expense / days, before.expense / daysIn(p.y, p.m))],
    ["Jumlah transaksi", now.count, before.count, change(now.count, before.count)],
  ]);
  // The last row (jumlah transaksi) is a count, not Rupiah. table() returns last row + 2.
  ws.getCell(r - 2, 3).numFmt = "0";
  ws.getCell(r - 2, 4).numFmt = "0";

  const budgetBy = new Map(categories.filter((c) => c.type === "expense" && c.budget).map((c) => [c.name, c.budget!]));
  const expenseRows = [...now.byCat.expense.entries()].sort((a, b) => b[1] - a[1]);
  for (const name of budgetBy.keys()) if (!now.byCat.expense.has(name)) expenseRows.push([name, 0]);
  r = heading(ws, r, 2, "Pengeluaran per kategori", "Sisa anggaran merah berarti sudah lewat batas.");
  r = table(
    ws, r, 2, "PengeluaranKategori",
    [{ name: "Kategori", total: "Total" }, { name: "Jumlah", fmt: RP, total: "sum" }, { name: "Porsi", fmt: PCT, total: "sum" }, { name: "Anggaran", fmt: RP, total: "sum" }, { name: "Sisa anggaran", fmt: RP }, { name: "Bulan lalu", fmt: RP, total: "sum" }],
    expenseRows.map(([name, v]) => {
      const b = budgetBy.get(name) ?? null;
      return [safe(name), v, now.expense ? v / now.expense : 0, b, b === null ? null : b - v, before.byCat.expense.get(name) ?? 0];
    }),
    { bars: [1], empty: "Belum ada pengeluaran" },
  );

  r = heading(ws, r, 2, "Pemasukan per kategori");
  r = table(
    ws, r, 2, "PemasukanKategori",
    [{ name: "Kategori", total: "Total" }, { name: "Jumlah", fmt: RP, total: "sum" }, { name: "Porsi", fmt: PCT, total: "sum" }, { name: "Bulan lalu", fmt: RP, total: "sum" }],
    [...now.byCat.income.entries()].sort((a, b) => b[1] - a[1]).map(([name, v]) => [safe(name), v, now.income ? v / now.income : 0, before.byCat.income.get(name) ?? 0]),
    { empty: "Belum ada pemasukan" },
  );

  r = heading(ws, r, 2, "Saldo per akun", "Masuk dan keluar di sini termasuk transfer, karena uangnya benar-benar berpindah akun.");
  r = table(
    ws, r, 2, "SaldoAkun",
    [{ name: "Akun", total: "Total" }, { name: "Awal bulan", fmt: RP, total: "sum" }, { name: "Masuk", fmt: RP, total: "sum", color: C.in }, { name: "Keluar", fmt: RP, total: "sum", color: C.out }, { name: "Akhir bulan", fmt: RP, total: "sum" }],
    accounts.map((a) => {
      let open = 0, inflow = 0, outflow = 0;
      for (const t of transactions) {
        if (t.accountId !== a.id || t.date > lastDay) continue;
        const v = t.type === "income" ? t.amount : -t.amount;
        if (t.date < firstDay) open += v;
        else if (v > 0) inflow += v;
        else outflow -= v;
      }
      return [safe(a.name), open, inflow, outflow, open + inflow - outflow];
    }),
    { empty: "Belum ada akun" },
  );

  // Weekly pattern: average spend per weekday, divided by how many of that weekday the month has.
  const perWeekday = WEEK.map(() => ({ total: 0, n: 0, days: 0 }));
  for (let d = 1; d <= days; d++) perWeekday[weekdayOf(`${ym}-${String(d).padStart(2, "0")}`)].days++;
  for (const t of monthTx) {
    if (t.type !== "expense" || t.transferId) continue;
    const w = perWeekday[weekdayOf(t.date)];
    w.total += t.amount;
    w.n++;
  }
  r = heading(ws, r, 2, "Pola per hari", "Rata-rata = total hari itu dibagi berapa kali hari itu ada di bulan ini.");
  r = table(
    ws, r, 2, "PolaHari",
    [{ name: "Hari", total: "Total" }, { name: "Total keluar", fmt: RP, total: "sum" }, { name: "Rata-rata", fmt: RP }, { name: "Transaksi", fmt: "0", total: "sum" }],
    WEEK.map((name, i) => [name, perWeekday[i].total, Math.round(perWeekday[i].total / Math.max(1, perWeekday[i].days)), perWeekday[i].n]),
    { bars: [2] },
  );

  r = heading(ws, r, 2, "5 pengeluaran terbesar");
  table(
    ws, r, 2, "Terbesar",
    [{ name: "Judul" }, { name: "Jumlah", fmt: RP }, { name: "Tanggal", fmt: DATE }, { name: "Kategori", left: true }, { name: "Akun", left: true }],
    monthTx.filter((t) => t.type === "expense" && !t.transferId).sort((a, b) => b.amount - a.amount).slice(0, 5)
      .map((t) => [safe(t.title), t.amount, asDate(t.date), safe(catName(t)), safe(accById.get(t.accountId)?.name ?? "-")]),
    { empty: "Belum ada pengeluaran" },
  );

  // ===== Kalender: fills are computed here (not conditional formatting) so phone previews show them too.
  const cal = sheet(wb, "Kalender", C.out, [2, 15, 15, 15, 15, 15, 15, 15]);
  let cr = title(cal, `Kalender pengeluaran · ${MONTHS[month - 1]} ${year}`, "Makin merah, makin besar pengeluaran hari itu. Transfer tidak dihitung.");
  WEEK.forEach((w, i) => {
    const c = cal.getCell(cr, 2 + i);
    c.value = w;
    c.font = font({ bold: true, color: { argb: "FF" + C.cream } });
    c.fill = fill(C.ink);
    c.alignment = { horizontal: "center", vertical: "middle" };
  });
  cal.getRow(cr).height = 22;
  cr++;
  const max = Math.max(1, ...now.byDay.values());
  const shade = (v: number) => {
    if (!v) return "FFFFFF";
    const t = 0.15 + 0.85 * Math.sqrt(v / max);
    const mix = (a: number, b: number) => Math.round(a + (b - a) * t).toString(16).padStart(2, "0");
    return (mix(0xfb, 0xc0) + mix(0xf3, 0x45) + mix(0xef, 0x3b)).toUpperCase();
  };
  let slot = weekdayOf(firstDay);
  for (let d = 1; d <= days; d++) {
    const key = `${ym}-${String(d).padStart(2, "0")}`;
    const v = now.byDay.get(key) ?? 0;
    const hex = shade(v);
    const dark = v / max > 0.45;
    const top = cal.getCell(cr, 2 + slot);
    const bottom = cal.getCell(cr + 1, 2 + slot);
    top.value = d;
    top.font = font({ size: 9, bold: true, color: { argb: "FF" + (dark ? "FFFFFF" : C.muted) } });
    top.alignment = { horizontal: "left", indent: 1 };
    bottom.value = v || null;
    bottom.numFmt = RP;
    bottom.font = font({ bold: true, color: { argb: "FF" + (dark ? "FFFFFF" : C.text) } });
    bottom.alignment = { horizontal: "right", vertical: "middle" };
    for (const c of [top, bottom]) {
      c.fill = fill(hex);
      c.border = { left: { style: "thin", color: { argb: "FFFFFFFF" } }, right: { style: "thin", color: { argb: "FFFFFFFF" } } };
    }
    bottom.border = { ...bottom.border, bottom: { style: "medium", color: { argb: "FFFFFFFF" } } };
    if (++slot === 7 || d === days) {
      cal.getRow(cr).height = 16;
      cal.getRow(cr + 1).height = 26;
      slot = 0;
      cr += 2;
    }
  }

  // ===== Rencana
  if (plan && (plan.bills.length || plan.goals.length || plan.debts.length)) {
    const pl = sheet(wb, "Rencana", C.warn, [2, 28, 18, 18, 18, 18, 18]);
    let pr = title(pl, "Rencana", `Tagihan rutin, target tabungan, dan utang piutang. Progres tabungan memakai saldo hari ini.${rates ? ` Tagihan valas dihitung dengan kurs ECB ${+rates.date.slice(8)} ${MONTHS[+rates.date.slice(5, 7) - 1]} ${rates.date.slice(0, 4)}: 1 USD = ${rp(rates.USD)}, 1 EUR = ${rp(rates.EUR)}.` : ""}`);
    pr = heading(pl, pr, 2, `Tagihan ${MONTHS[month - 1]}`);
    pr = table(
      pl, pr, 2, "Tagihan",
      // Nominal is text so each bill keeps its own currency; only the Rupiah column is summed.
      [{ name: "Tagihan", total: "Total" }, { name: "Jatuh tempo", fmt: DATE }, { name: "Nominal" }, { name: "Dalam Rupiah", fmt: RP, total: "sum" }, { name: "Status", left: true }],
      [...plan.bills].sort((a, b) => a.day - b.day).map((b) => [
        safe(b.name),
        asDate(`${ym}-${String(Math.min(b.day, days)).padStart(2, "0")}`),
        formatBillAmount(b.amount, b.currency),
        billIdr(b, rates) ?? null,
        // shortcut: only the last paid month is stored, so older months show "Lunas" if paid later too; fine for a monthly report
        b.paidMonth && b.paidMonth >= ym ? "Lunas" : "Belum dibayar",
      ]),
      { empty: "Belum ada tagihan" },
    );
    pr = heading(pl, pr, 2, "Target tabungan");
    pr = table(
      pl, pr, 2, "Target",
      [{ name: "Target" }, { name: "Nominal", fmt: RP }, { name: "Terkumpul", fmt: RP }, { name: "Progres", fmt: PCT }, { name: "Tenggat", fmt: DATE }, { name: "Perlu per bulan", fmt: RP }],
      plan.goals.map((g) => {
        const have = g.accountId ? Math.max(0, accById.get(g.accountId)?.balance ?? 0) : g.saved ?? 0;
        const left = Math.max(0, g.target - have);
        const months = g.deadline ? Math.max(1, (+g.deadline.slice(0, 4) - year) * 12 + (+g.deadline.slice(5, 7) - month)) : null;
        return [safe(g.name), g.target, have, Math.min(1, have / g.target), g.deadline ? asDate(g.deadline) : null, months ? Math.ceil(left / months) : null];
      }),
      { bars: [3], empty: "Belum ada target" },
    );
    pr = heading(pl, pr, 2, "Utang piutang yang belum lunas");
    table(
      pl, pr, 2, "Utang",
      [{ name: "Nama", total: "Total" }, { name: "Jenis", left: true }, { name: "Nominal", fmt: RP, total: "sum" }, { name: "Sejak", fmt: DATE }, { name: "Catatan", left: true }],
      plan.debts.filter((d) => !d.settled).map((d) => [safe(d.person), d.direction === "owed_to_me" ? "Piutang (dia berutang)" : "Utang (kamu berutang)", d.amount, asDate(d.date), safe(d.note ?? "")]),
      { empty: "Tidak ada utang piutang" },
    );
  }

  // ===== Harian
  const daily = sheet(wb, "Harian", "5E8F9E", [14, 9, 18, 18, 18, 11]);
  daily.views = [{ showGridLines: false, state: "frozen", ySplit: 1 }];
  const perDay = Array.from({ length: days }, () => ({ in: 0, out: 0, n: 0 }));
  for (const t of monthTx) {
    if (t.transferId) continue;
    const d = perDay[+t.date.slice(8, 10) - 1];
    d.n++;
    if (t.type === "income") d.in += t.amount;
    else d.out += t.amount;
  }
  table(
    daily, 1, 1, "Harian",
    [{ name: "Tanggal", fmt: DATE, total: "Total" }, { name: "Hari", left: true }, { name: "Masuk", fmt: RP, total: "sum", color: C.in }, { name: "Keluar", fmt: RP, total: "sum", color: C.out }, { name: "Bersih", fmt: RP, total: "sum" }, { name: "Transaksi", fmt: "0", total: "sum" }],
    perDay.map((d, i) => {
      const key = `${ym}-${String(i + 1).padStart(2, "0")}`;
      return [asDate(key), WEEK[weekdayOf(key)], d.in, d.out, d.in - d.out, d.n];
    }),
    { bars: [3] },
  );

  // ===== Transaksi
  transactionsTable(wb.addWorksheet("Transaksi", { properties: { tabColor: { argb: "FF" + C.in } } }), "Transaksi", monthTx, catName, accById);
  wb.getWorksheet("Transaksi")!.columns = [14, 13, 18, 18, 28, 30, 17, 17].map((width) => ({ width }));

  // ===== Grafik
  const pieCats = topSlices(now.byCat.expense);
  await chartSheet(wb, [
    () => (pieCats.length ? renderPieChart(pieCats.map((c) => c[0]), pieCats.map((c) => c[1]), `Pengeluaran per kategori · ${MONTHS[month - 1]}`) : Promise.resolve(null)),
    () => renderGroupedBarChart(
      perDay.map((_, i) => String(i + 1)),
      [{ label: "Keluar", data: perDay.map((d) => d.out), color: "#C0453B" }],
      `Pengeluaran per hari · ${MONTHS[month - 1]}`,
    ),
    () => renderGroupedBarChart(
      [MONTHS[p.m - 1], MONTHS[month - 1]],
      [
        { label: "Masuk", data: [before.income, now.income], color: "#2E8A5C" },
        { label: "Keluar", data: [before.expense, now.expense], color: "#C0453B" },
      ],
      "Masuk vs keluar",
    ),
  ]);

  return Buffer.from(await wb.xlsx.writeBuffer());
}

function topSlices(map: Map<string, number>, max = 8): [string, number][] {
  const sorted = [...map.entries()].sort((a, b) => b[1] - a[1]);
  if (sorted.length <= max) return sorted;
  return [...sorted.slice(0, max - 1), ["Lainnya", sorted.slice(max - 1).reduce((s, [, v]) => s + v, 0)]];
}

// ---------------------------------------------------------------- yearly

export async function buildYearlyReportBuffer(input: ReportInput): Promise<Buffer> {
  const { year, transactions, categories, accounts } = input;
  const catName = namer(categories);
  const accById = new Map(accounts.map((a) => [a.id, a]));
  const months = MONTHS.map((_, i) => totals(transactions, ymOf(year, i + 1), catName));
  const all = totals(transactions, String(year), catName);
  const prevYear = totals(transactions, String(year - 1), catName);

  const wb = new ExcelJS.Workbook();
  wb.creator = "Taskflow";
  wb.created = new Date();

  const ws = sheet(wb, "Ringkasan", C.ink, [2, 16, 18, 18, 18, 14, 12]);
  let r = title(ws, `Laporan Keuangan Tahunan · ${year}`, "Transfer antar akun sendiri tidak dihitung sebagai pemasukan atau pengeluaran.");

  const active = months.map((m, i) => ({ m, i })).filter(({ m }) => m.count > 0);
  const lines: string[] = [];
  if (active.length === 0) lines.push("Belum ada transaksi di tahun ini.");
  else {
    lines.push(`Total masuk ${rp(all.income)}, keluar ${rp(all.expense)}, bersih ${all.net >= 0 ? "+" : "−"}${rp(all.net)}.`);
    if (all.income > 0) lines.push(`Tersimpan ${pct(Math.max(0, all.net) / all.income)} dari semua pemasukan tahun ini.`);
    const most = [...active].sort((a, b) => b.m.expense - a.m.expense)[0];
    const best = [...active].sort((a, b) => b.m.net - a.m.net)[0];
    lines.push(`Bulan paling boros: ${MONTHS[most.i]} (${rp(most.m.expense)}). Bulan paling hemat: ${MONTHS[best.i]} (bersih ${best.m.net >= 0 ? "+" : "−"}${rp(best.m.net)}).`);
    const top = [...all.byCat.expense.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top) lines.push(`Kategori terbesar setahun: ${top[0]}, ${rp(top[1])} (${pct(top[1] / Math.max(1, all.expense))}).`);
    if (prevYear.expense > 0) {
      const d = all.expense - prevYear.expense;
      lines.push(`Pengeluaran ${d >= 0 ? "naik" : "turun"} ${pct(Math.abs(d) / prevYear.expense)} dibanding ${year - 1}.`);
    }
    lines.push(`Rata-rata keluar per bulan aktif: ${rp(all.expense / active.length)}.`);
  }
  r = notes(ws, r, lines, 6);

  r = heading(ws, r, 2, "Per bulan");
  r = table(
    ws, r, 2, "PerBulan",
    [{ name: "Bulan", total: "Total" }, { name: "Masuk", fmt: RP, total: "sum", color: C.in }, { name: "Keluar", fmt: RP, total: "sum", color: C.out }, { name: "Bersih", fmt: RP, total: "sum" }, { name: "Tersimpan", fmt: PCT }, { name: "Transaksi", fmt: "0", total: "sum" }],
    months.map((m, i) => [MONTHS[i], m.income, m.expense, m.net, m.income > 0 ? m.net / m.income : null, m.count]),
    { bars: [2] },
  );

  // Category × month grid for spending.
  const catSheet = sheet(wb, "Kategori", C.out, [24, ...MON.map(() => 13), 16]);
  catSheet.views = [{ showGridLines: false, state: "frozen", xSplit: 1, ySplit: 1 }];
  const names = [...all.byCat.expense.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  table(
    catSheet, 1, 1, "KategoriBulan",
    [{ name: "Kategori", total: "Total" }, ...MON.map((n) => ({ name: n, fmt: RP, total: "sum" })), { name: "Setahun", fmt: RP, total: "sum" }],
    names.map((n) => [safe(n), ...months.map((m) => m.byCat.expense.get(n) ?? 0), all.byCat.expense.get(n) ?? 0]),
    { bars: [13], empty: "Belum ada pengeluaran" },
  );

  const txs = wb.addWorksheet("Transaksi", { properties: { tabColor: { argb: "FF" + C.in } } });
  transactionsTable(txs, "Transaksi", transactions.filter((t) => t.date.startsWith(String(year))).sort((a, b) => a.date.localeCompare(b.date)), catName, accById);
  txs.columns = [14, 13, 18, 18, 28, 30, 17, 17].map((width) => ({ width }));

  const pie = topSlices(all.byCat.expense);
  await chartSheet(wb, [
    () => renderGroupedBarChart(MON, [
      { label: "Masuk", data: months.map((m) => m.income), color: "#2E8A5C" },
      { label: "Keluar", data: months.map((m) => m.expense), color: "#C0453B" },
    ], `Masuk vs keluar · ${year}`),
    () => (pie.length ? renderPieChart(pie.map((c) => c[0]), pie.map((c) => c[1]), `Pengeluaran per kategori · ${year}`) : Promise.resolve(null)),
  ]);

  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function monthlyReportFilename(year: number, month: number): string {
  return `Laporan-Keuangan-${year}-${String(month).padStart(2, "0")}.xlsx`;
}

export function yearlyReportFilename(year: number): string {
  return `Laporan-Keuangan-${year}.xlsx`;
}
