import { ArrowDown, ArrowUp, ArrowUpDown, Check } from "lucide-react";
import Link from "@outlett/api-client/router";

import { listQuery, type ListSpec, type ListState, type Page } from "@core/lib/list-params";
import { PaginationBar } from "@ui/pagination";
import { cn } from "@ui/utils";

import { PageSizeSelect, SearchBox, ToolbarMenu } from "@/components/shared/list-inputs";

/** Everything a list control needs to build links that keep the rest of the URL state intact. */
export type ListCtx = { state: ListState; spec: ListSpec; extra?: Record<string, string> };

/**
 * Link target for the list with `patch` applied. Always a string starting with "?":
 * an empty href resolves to the current URL (filters included), so clearing a
 * filter would otherwise do nothing; a bare "?" means "this page, no query".
 */
export const hrefFor = (c: ListCtx, patch: Parameters<typeof listQuery>[2]) => `?${new URLSearchParams(listQuery(c.state, c.spec, patch, c.extra))}`.replace(/\?$/, "?");

type ChipGroup = { key: string; title?: string; options: { value: string; label: string; count?: number }[] };

/** "location" -> "Location"; pages can pass a nicer `title`. */
const groupTitle = (g: ChipGroup) => g.title ?? g.key.charAt(0).toUpperCase() + g.key.slice(1);

/**
 * Search box with Filter and Sort buttons, in the card header of a list.
 * Filter options (`chips`) and sort options (`sorts`) open in small panels
 * under their buttons, so the toolbar stays one tidy row.
 */
export function ListToolbar({ list, placeholder, chips, sorts, children }: {
  list: ListCtx;
  placeholder: string;
  chips?: ChipGroup[];
  /** Sort choices for lists without sortable column headers. Picking the current one reverses it. */
  sorts?: { value: string; label: string; /** Direction used when first picked (default "asc"). */ dir?: "asc" | "desc" }[];
  children?: React.ReactNode;
}) {
  const groups = chips?.filter((g) => g.options.length > 1) ?? [];
  const activeFilters = groups.filter((g) => (list.state.filters[g.key] ?? "") !== "").length;
  const currentSort = sorts?.find((o) => o.value === list.state.sort);
  const Arrow = list.state.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        {groups.length > 0 && (
          <ToolbarMenu icon="filter" label="Filter" badge={activeFilters}>
            <div className="space-y-3">
              {groups.map((group) => (
                <div key={group.key}>
                  <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">{groupTitle(group)}</p>
                  <div role="group" aria-label={groupTitle(group)} className="-mx-1 space-y-0.5">
                    {group.options.map((o) => {
                      const active = (list.state.filters[group.key] ?? "") === o.value;
                      return (
                        <Link key={`opt:${o.value}`} scroll={false} href={hrefFor(list, { [group.key]: o.value })} role="menuitemcheckbox" aria-checked={active} className={cn("flex items-center gap-2.5 rounded-md px-1 py-1.5 text-sm transition-colors hover:bg-muted", active && "font-medium")}>
                          <span aria-hidden className={cn("flex size-4 shrink-0 items-center justify-center rounded-sm border", active ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background")}>
                            {active && <Check className="size-3" strokeWidth={3} />}
                          </span>
                          <span className="flex-1">{o.label}</span>
                          {o.count !== undefined && <span className="text-xs tabular-nums text-muted-foreground">{o.count}</span>}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
              {activeFilters > 0 && (
                <Link scroll={false} href={hrefFor(list, Object.fromEntries(groups.map((g) => [g.key, ""])))} className="block border-t pt-2 text-xs font-medium text-primary hover:underline">Clear filters</Link>
              )}
            </div>
          </ToolbarMenu>
        )}
        {sorts && sorts.length > 0 && (
          <ToolbarMenu icon="sort" label={<>Sort{currentSort && <span className="font-normal text-muted-foreground">: {currentSort.label}</span>}{currentSort && <Arrow className="size-3.5" />}</>}>
            <ul className="-m-1 space-y-0.5">
              {sorts.map((o) => {
                const active = list.state.sort === o.value;
                const dir = active ? (list.state.dir === "asc" ? "desc" : "asc") : (o.dir ?? "asc");
                return (
                  <li key={o.value}>
                    <Link scroll={false} href={hrefFor(list, { sort: o.value, dir })} aria-current={active ? "true" : undefined} className={cn("flex items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-muted", active && "bg-secondary font-medium text-secondary-foreground")}>
                      {o.label}
                      {active ? <span className="flex items-center gap-1 text-xs text-muted-foreground">{list.state.dir === "asc" ? "Ascending" : "Descending"}<Arrow className="size-3.5" /></span> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 border-t pt-2 text-xs text-muted-foreground">Pick the current one again to reverse the order.</p>
          </ToolbarMenu>
        )}
        {children}
      </div>
      <SearchBox defaultValue={list.state.q} placeholder={placeholder} />
    </div>
  );
}

/** A column header that sorts the list by this column; click again to reverse. */
export function SortTh({ list, column, children, className }: { list: ListCtx; column: string; children: React.ReactNode; className?: string }) {
  const active = list.state.sort === column;
  const nextDir = active && list.state.dir === "asc" ? "desc" : "asc";
  const Icon = !active ? ArrowUpDown : list.state.dir === "asc" ? ArrowUp : ArrowDown;
  const right = className?.includes("text-right");
  return (
    <th aria-sort={active ? (list.state.dir === "asc" ? "ascending" : "descending") : "none"} className={cn("whitespace-nowrap border-b pb-2.5 pr-3 text-xs font-medium uppercase tracking-wide text-muted-foreground", className)}>
      <Link scroll={false} href={hrefFor(list, { sort: column, dir: nextDir })} className={cn("inline-flex items-center gap-1 uppercase transition-colors hover:text-foreground", right && "flex-row-reverse", active && "text-foreground")}>
        {children}<Icon className={cn("size-3", !active && "opacity-40")} />
      </Link>
    </th>
  );
}

/** "Showing 1–25 of 140", page links and a page-size picker. Renders nothing for an empty list. */
export function Pagination({ list, page, noun = "results" }: { list: ListCtx; page: Page<unknown>; noun?: string }) {
  return (
    <PaginationBar
      page={page}
      noun={noun}
      sizeControl={<PageSizeSelect value={list.state.size} defaultSize={list.spec.defaultSize} />}
      renderPage={(target, props) => <Link scroll={false} href={hrefFor(list, { page: target })} {...props} />}
    />
  );
}
