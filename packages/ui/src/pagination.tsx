import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@ui/utils";

function windowed(page: number, count: number) {
  const out: (number | "…")[] = [];
  const near = new Set([1, count, page - 1, page, page + 1]);
  for (let p = 1; p <= count; p++) {
    if (near.has(p)) out.push(p);
    else if (out[out.length - 1] !== "…") out.push("…");
  }
  return out;
}

export type PageInfo = { total: number; page: number; pageCount: number; from: number; to: number };
/** How one page control is drawn: a link in the dashboard (pages live in the URL), a button in the billing app. */
export type RenderPage = (target: number, props: { className: string; children: React.ReactNode; "aria-label"?: string; "aria-current"?: "page" }) => React.ReactNode;

/**
 * "Showing 1–25 of 140" with page controls and a slot for the page-size picker.
 * Renders nothing for an empty list. The caller decides how going to a page works.
 */
export function PaginationBar({ page, noun = "results", sizeControl, renderPage }: { page: PageInfo; noun?: string; sizeControl?: React.ReactNode; renderPage: RenderPage }) {
  if (page.total === 0) return null;
  const btn = "inline-flex h-8 min-w-8 items-center justify-center rounded-md border px-2 text-sm transition-colors";
  return (
    <nav aria-label="Pagination" className="mt-4 flex flex-col gap-3 border-t pt-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="text-muted-foreground">Showing <span className="font-medium text-foreground tabular-nums">{page.from}–{page.to}</span> of <span className="font-medium text-foreground tabular-nums">{page.total}</span> {noun}</p>
      <div className="flex flex-wrap items-center gap-3">
        {sizeControl}
        {page.pageCount > 1 && (
          <div className="flex items-center gap-1">
            {page.page > 1
              ? renderPage(page.page - 1, { className: cn(btn, "hover:bg-muted"), "aria-label": "Previous page", children: <ChevronLeft className="size-4" /> })
              : <span className={cn(btn, "opacity-40")} aria-disabled><ChevronLeft className="size-4" /></span>}
            {windowed(page.page, page.pageCount).map((p, i) => p === "…"
              ? <span key={`gap${i}`} className="px-1 text-muted-foreground">…</span>
              : <span key={p} className="contents">{renderPage(p, { className: cn(btn, p === page.page ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"), "aria-current": p === page.page ? "page" : undefined, children: p })}</span>)}
            {page.page < page.pageCount
              ? renderPage(page.page + 1, { className: cn(btn, "hover:bg-muted"), "aria-label": "Next page", children: <ChevronRight className="size-4" /> })
              : <span className={cn(btn, "opacity-40")} aria-disabled><ChevronRight className="size-4" /></span>}
          </div>
        )}
      </div>
    </nav>
  );
}
