import { respond } from "@/server/http";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { z } from "zod";

import { requireOutletContext } from "../../../../../../../../../server/session";
import { getPurchaseDayInvoice, listPurchaseArchives } from "@outlett/services/purchases";

// Standard PDF fonts cannot draw ₹ or non-Latin text, so amounts use "Rs." and text is reduced to Latin-1.
const latin = (v: string) => v.replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
const money = (v: string | number) => `Rs. ${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const qtyFmt = (v: string) => String(Number(Number(v).toFixed(3)));
const niceDate = (d: string) => new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const below100 = (n: number) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`);
const below1000 = (n: number) => [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : "", below100(n % 100)].filter(Boolean).join(" ");
/** Indian numbering (lakh, crore), e.g. 125000.5 -> "One Lakhs Twenty Five Thousands Rupees and Fifty Paise". */
function amountInWords(amount: string) {
  const total = Math.round(Number(amount) * 100);
  const rupees = Math.floor(total / 100), paise = total % 100;
  const parts: string[] = [];
  let rest = rupees;
  for (const [size, label] of [[10000000, "Crores"], [100000, "Lakhs"], [1000, "Thousands"]] as const) {
    const n = Math.floor(rest / size);
    rest %= size;
    if (n) parts.push(`${below1000(n)} ${label}`);
  }
  if (rest) parts.push(below1000(rest));
  const words = parts.join(" ") || "Zero";
  return `${words} Rupees${paise ? ` and ${below100(paise)} Paise` : ""}`;
}

/** Invoice PDF for everything purchased in the current sub-outlet on one day. */
async function download(request: Request, { params }: RouteContext<"/api/dashboard/outlet/[outletSlug]/inventory/purchases/invoice/[date]">) {
  const { outletSlug, date } = await params;
  if (!z.iso.date().safeParse(date).success) return new Response("Not found", { status: 404 });
  const { ctx } = await requireOutletContext(outletSlug, "outlet-stock");
  const archiveId = new URL(request.url).searchParams.get("archive");
  const archive = archiveId && (await listPurchaseArchives(ctx)).find((location) => location.id === archiveId);
  if (archiveId && !archive) return new Response("Purchase archive not found", { status: 404 });
  const inv = await getPurchaseDayInvoice(archive ? { ...ctx, subOutletId: archive.id } : ctx, date);
  if (!inv) return new Response("No purchases on this day", { status: 404 });

  const pdf = await PDFDocument.create();
  const [yy, mm, dd] = date.split("-");
  const title = `${inv.subOutletName} Purchase Invoice ${dd}-${mm}-${yy}`;
  pdf.setTitle(title);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 595, H = 842, M = 40, ROW = 22;
  // Table geometry: column boundaries (x), with a 6pt cell padding.
  const TW = W - 2 * M, PAD = 6;
  const edges = [M, M + 40, M + 200, M + 250, M + 310, M + 410, M + TW];
  const [cSno, cName, cUnit, cQty, cRate, cAmt] = [0, 1, 2, 3, 4, 5];
  const dark = rgb(0.1, 0.1, 0.12), border = rgb(0.25, 0.25, 0.3);

  let page = pdf.addPage([W, H]);
  let y = H - M;
  const text = (t: string, x: number, yy: number, f: PDFFont = font, size = 10, align: "l" | "r" = "l", color = dark) => {
    const s = latin(t);
    page.drawText(s, { x: align === "r" ? x - f.widthOfTextAtSize(s, size) : x, y: yy, size, font: f, color });
  };
  const fit = (t: string, f: PDFFont, size: number, max: number) => { const full = latin(t); let s = full; while (s.length > 1 && f.widthOfTextAtSize(s, size) > max) s = s.slice(0, -1); return s === full ? s : `${s.trimEnd()}...`; };
  // Draws one bordered row; cells are [column, text, align].
  const row = (top: number, cells: [number, string, "l" | "r"][], f: PDFFont, fill?: ReturnType<typeof rgb>) => {
    const bottom = top - ROW;
    if (fill) page.drawRectangle({ x: M, y: bottom, width: TW, height: ROW, color: fill });
    for (let i = 0; i < edges.length; i++) page.drawLine({ start: { x: edges[i], y: top }, end: { x: edges[i], y: bottom }, thickness: 0.8, color: border });
    page.drawLine({ start: { x: M, y: top }, end: { x: M + TW, y: top }, thickness: 0.8, color: border });
    page.drawLine({ start: { x: M, y: bottom }, end: { x: M + TW, y: bottom }, thickness: 0.8, color: border });
    for (const [c, t, align] of cells) {
      const max = edges[c + 1] - edges[c] - 2 * PAD;
      text(fit(t, f, 10, max), align === "r" ? edges[c + 1] - PAD : edges[c] + PAD, bottom + 7, f, 10, align);
    }
    return bottom;
  };

  text("PURCHASE INVOICE", M, y - 14, bold, 18);
  text(`Date: ${niceDate(inv.date)}`, W - M, y - 8, font, 10, "r");
  y -= 44;
  text(`To: ${inv.subOutletName}`, M, y, bold, 11);
  y -= 16;
  text(`Created By: ${inv.createdBy.join(", ")}`, M, y, bold, 11);
  y -= 30;

  const header = () => {
    y = row(y, [[cSno, "S.No", "l"], [cName, "Raw Material", "l"], [cUnit, "Unit", "l"], [cQty, "Qty", "r"], [cRate, "Price", "r"], [cAmt, "Amount", "r"]], bold, rgb(0.92, 0.92, 0.95));
  };
  header();
  inv.lines.forEach((l, i) => {
    if (y < M + 2 * ROW) { page = pdf.addPage([W, H]); y = H - M; header(); }
    y = row(y, [[cSno, String(i + 1), "l"], [cName, l.name, "l"], [cUnit, l.unit, "l"], [cQty, qtyFmt(l.qty), "r"], [cRate, money(l.rate), "r"], [cAmt, money(l.amount), "r"]], font);
  });
  if (y < M + 2 * ROW) { page = pdf.addPage([W, H]); y = H - M; }
  // Grand total row: label spans the first five columns.
  const top = y, bottom = y - ROW;
  page.drawRectangle({ x: M, y: bottom, width: TW, height: ROW, color: rgb(0.92, 0.92, 0.95) });
  for (const x of [M, edges[5], M + TW]) page.drawLine({ start: { x, y: top }, end: { x, y: bottom }, thickness: 0.8, color: border });
  page.drawLine({ start: { x: M, y: top }, end: { x: M + TW, y: top }, thickness: 0.8, color: border });
  page.drawLine({ start: { x: M, y: bottom }, end: { x: M + TW, y: bottom }, thickness: 0.8, color: border });
  text("Grand Total", edges[5] - PAD, bottom + 7, bold, 10, "r");
  text(money(inv.grandTotal), M + TW - PAD, bottom + 7, bold, 10, "r");
  // Total amount in words: a full-width table row under the grand total, right aligned.
  const wTop = bottom, wBottom = bottom - ROW;
  for (const x of [M, M + TW]) page.drawLine({ start: { x, y: wTop }, end: { x, y: wBottom }, thickness: 0.8, color: border });
  page.drawLine({ start: { x: M, y: wBottom }, end: { x: M + TW, y: wBottom }, thickness: 0.8, color: border });
  const words = `Total Amount In Words: ${amountInWords(inv.grandTotal)}`;
  text(fit(words, bold, 10, TW - 2 * PAD), M + TW - PAD, wBottom + 7, bold, 10, "r");

  const bytes = await pdf.save();
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${latin(title).replace(/[\\/:*?"<>|]/g, "_")}.pdf"; filename*=UTF-8''${encodeURIComponent(title)}.pdf`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export function GET(...args: Parameters<typeof download>) {
  return respond(() => download(...args));
}
