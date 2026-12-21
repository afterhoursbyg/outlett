"use client";

import { PageTabs } from "@/shared/ui/page-parts";
import { DataTable } from "@ui/data-table";
import { ClipboardList, Download, Package, Percent, Search, Star, Tags, UserRound, UtensilsCrossed, type LucideIcon } from "lucide-react";
import Link from "@outlett/api-client/router";
import { usePathname } from "@outlett/api-client/router";
import { useState, useSyncExternalStore } from "react";

import { formatDate, formatDateTime, formatINR } from "@core/lib/format";
import { REPORT_GROUPS, REPORTS, type ReportColumn, type ReportDef, type ReportGroupKey } from "@core/lib/report-catalog";
import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { cn } from "@ui/utils";

/* Tabs --------------------------------------------------------------------------- */

export function ReportsTabs({ outletSlug }: { outletSlug: string }) {
  const pathname = usePathname();
  const base = `/outlet/${outletSlug}/reports`;
  const tabs = [{ href: `${base}/day-end`, label: "Day end summary" }, { href: `${base}/all`, label: "Other reports" }];
  return <PageTabs label="Report sections" tabs={tabs.map((tab) => ({ ...tab, active: pathname.startsWith(tab.href) }))} />;
}

/* Favourites: kept in this browser ----------------------------------------------- */

const FAV_KEY = "outlett:favourite-reports";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); window.addEventListener("storage", fn); return () => { listeners.delete(fn); window.removeEventListener("storage", fn); }; };
const readFavourites = () => { try { return window.localStorage.getItem(FAV_KEY) ?? ""; } catch { return ""; } };
function useFavourites() {
  const raw = useSyncExternalStore(subscribe, readFavourites, () => "");
  const keys = raw ? raw.split(",") : [];
  const toggle = (key: string) => {
    const next = keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key];
    try { window.localStorage.setItem(FAV_KEY, next.join(",")); } catch { /* private mode: favourites just do not stick */ }
    listeners.forEach((fn) => fn());
  };
  return { keys, toggle };
}

/* Catalog ------------------------------------------------------------------------ */

const groupIcon: Record<ReportGroupKey, LucideIcon> = { restaurant: UtensilsCrossed, order: ClipboardList, item: Package, category: Tags, customer: UserRound, discount: Percent, other: ClipboardList };

/** Every report as a card, grouped like the left rail; the star keeps the ones used most on top. */
export function ReportCatalog({ outletSlug }: { outletSlug: string }) {
  const { keys, toggle } = useFavourites();
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const matches = (r: ReportDef) => !needle || r.title.toLowerCase().includes(needle) || r.description.toLowerCase().includes(needle);
  const favourites = REPORTS.filter((r) => keys.includes(r.key) && matches(r));
  const sections = [
    { key: "favourite", title: "Favourite", description: "Reports you starred, to open them quickly.", icon: Star, reports: favourites },
    ...REPORT_GROUPS.map((g) => ({ ...g, icon: groupIcon[g.key], reports: REPORTS.filter((r) => r.group === g.key && matches(r)) })),
  ];
  const shown = needle ? sections.filter((s) => s.reports.length > 0) : sections;

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <nav aria-label="Report groups" className="shrink-0 overflow-hidden rounded-xl border bg-card lg:sticky lg:top-20 lg:w-72">
        {sections.map((s) => (
          <a key={s.key} href={`#${s.key}`} className="flex items-center gap-3 border-b px-4 py-3.5 text-sm font-medium text-muted-foreground transition-colors last:border-b-0 hover:bg-muted hover:text-foreground">
            <s.icon className="size-4 shrink-0" />
            <span className="mr-auto">{s.title}</span>
            <span className="text-xs tabular-nums">{s.reports.length}</span>
          </a>
        ))}
      </nav>

      <div className="min-w-0 flex-1 space-y-6">
        <div className="relative rounded-xl border bg-card p-3">
          <Search className="pointer-events-none absolute left-6 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search for reports here…" className="max-w-md pl-9" />
        </div>

        {shown.length === 0 && <p className="rounded-xl border border-dashed bg-card px-4 py-12 text-center text-sm text-muted-foreground">No report matches &ldquo;{q.trim()}&rdquo;.</p>}
        {shown.map((s) => (
          <section key={s.key} id={s.key} className="scroll-mt-24 rounded-xl border bg-card p-5">
            <h2 className="text-base font-semibold">{s.title}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{s.description}</p>
            {s.reports.length === 0 ? (
              <div className="py-10 text-center">
                <Star className="mx-auto size-7 text-muted-foreground/50" />
                <p className="mt-2 text-sm font-medium">{s.key === "favourite" ? "No favourite reports yet" : "No reports here"}</p>
                {s.key === "favourite" && <p className="text-sm text-muted-foreground">Star a report below to keep it here.</p>}
              </div>
            ) : (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {s.reports.map((r) => {
                  const starred = keys.includes(r.key);
                  return (
                    <article key={r.key} className="flex min-h-32 flex-col rounded-lg border p-4 transition-colors hover:border-primary/50">
                      <div className="flex items-start gap-2">
                        <h3 className="mr-auto font-semibold">{r.title}</h3>
                        <button type="button" onClick={() => toggle(r.key)} aria-pressed={starred} aria-label={starred ? `Remove ${r.title} from favourites` : `Add ${r.title} to favourites`} className="rounded p-1 text-muted-foreground hover:text-amber-500">
                          <Star className={cn("size-4", starred && "fill-amber-400 text-amber-500")} />
                        </button>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{r.description}</p>
                      <div className="mt-auto flex items-center justify-between pt-3">
                        <span className="text-xs text-muted-foreground">{r.scope === "outlet" ? "All sub-outlets" : "This sub-outlet"}</span>
                        <Link href={`/outlet/${outletSlug}/reports/all/${r.key}`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">View details</Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

/* One report --------------------------------------------------------------------- */

type Row = Record<string, string | number | null>;
const numeric = (c: ReportColumn) => c.type === "money" || c.type === "int" || c.type === "qty";

function cell(c: ReportColumn, v: string | number | null) {
  if (v === null || v === "") return "—";
  if (c.type === "money") return formatINR(v, true);
  if (c.type === "date") return formatDate(String(v));
  if (c.type === "datetime") return formatDateTime(String(v));
  return String(v);
}

/** Adds up money and count columns. Averages and prices are left out: a sum of those means nothing. */
const NO_TOTAL = new Set(["billNo", "kotNo", "average", "perPerson", "price"]);
function totals(columns: ReportColumn[], rows: Row[]) {
  return columns.map((c) => (numeric(c) && !NO_TOTAL.has(c.key) ? rows.reduce((s, r) => s + Math.round(Number(r[c.key] ?? 0) * 1000), 0) / 1000 : null));
}

function downloadCsv(name: string, columns: ReportColumn[], rows: Row[]) {
  const esc = (value: string | number | null, text: boolean) => {
    let cell = value === null ? "" : String(value);
    if (text && /^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/.test(cell)) cell = "'" + cell;
    return /[",\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
  };
  const csv = [
    columns.map((column) => esc(column.label, true)).join(","),
    ...rows.map((row) => columns.map((column) => {
      const value = row[column.key] ?? null;
      return esc(value, !numeric(column) || (value !== null && !Number.isFinite(Number(value))));
    }).join(",")),
  ].join("\n");
  const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportTable({ report, rows, from, to, truncated }: { report: ReportDef; rows: Row[]; from: string; to: string; truncated: boolean }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = needle ? rows.filter((r) => report.columns.some((c) => String(r[c.key] ?? "").toLowerCase().includes(needle))) : rows;
  const sum = totals(report.columns, shown);
  const hasTotals = sum.some((v) => v !== null);
  return (
    <div className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search in this report" className="h-9 w-64 pl-9" />
        </div>
        <span className="mr-auto text-sm text-muted-foreground tabular-nums">{shown.length} row{shown.length === 1 ? "" : "s"}</span>
        <Button variant="outline" size="sm" disabled={shown.length === 0} onClick={() => downloadCsv(`${report.key}_${from}_${to}`, report.columns, shown)}><Download />Download CSV</Button>
      </div>
      {truncated && <p className="border-b bg-amber-50 px-4 py-2 text-sm text-amber-800">Only the first 5,000 rows are shown. Choose a shorter period to see everything.</p>}
      <DataTable className="mx-0 px-0 overflow-x-auto" tableClassName="min-w-0">
          <thead className="border-b bg-muted/50">
            <tr>{report.columns.map((c) => <th key={c.key} scope="col" className={cn("whitespace-nowrap px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground", numeric(c) ? "text-right" : "text-left")}>{c.label}</th>)}</tr>
          </thead>
          <tbody className="divide-y">
            {shown.map((r, i) => (
              <tr key={i} className="hover:bg-muted/40">
                {report.columns.map((c, n) => <td key={c.key} className={cn("px-4 py-2.5", numeric(c) ? "whitespace-nowrap text-right tabular-nums" : n === 0 ? "font-medium" : "text-muted-foreground")}>{cell(c, r[c.key] ?? null)}</td>)}
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={report.columns.length} className="px-4 py-14 text-center text-muted-foreground">{rows.length === 0 ? "Nothing to show for this period." : "No rows match your search."}</td></tr>}
          </tbody>
          {hasTotals && shown.length > 0 && (
            <tfoot className="border-t-2 bg-muted/40 font-semibold">
              <tr>{report.columns.map((c, n) => <td key={c.key} className={cn("px-4 py-2.5", numeric(c) && "whitespace-nowrap text-right tabular-nums")}>{sum[n] !== null ? (c.type === "money" ? formatINR(sum[n], true) : sum[n]) : n === 0 ? "Total" : ""}</td>)}</tr>
            </tfoot>
          )}
        </DataTable>
    </div>
  );
}
