/**
 * URL-driven list state shared by every list page: ?q=&sort=&dir=&page=&size=
 * plus page-specific filters. The URL is the single source of truth, so lists
 * are shareable, survive reloads and work with the back button. Everything is
 * validated against a whitelist, so a hand-edited URL can never reach a query.
 */
export type SearchParams = Record<string, string | string[] | undefined>;

export const PAGE_SIZES = [10, 25, 50, 100] as const;

export type ListSpec<S extends string = string> = {
  /** Columns the list may be sorted by. */
  sorts: readonly S[];
  defaultSort: S;
  defaultDir?: "asc" | "desc";
  defaultSize?: (typeof PAGE_SIZES)[number];
  /** Allowed values per filter key; an unknown value falls back to "" (no filter). */
  filters?: Record<string, readonly string[]>;
};

export type ListState<S extends string = string> = {
  q: string;
  sort: S;
  dir: "asc" | "desc";
  page: number;
  size: number;
  filters: Record<string, string>;
};

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseList<S extends string>(sp: SearchParams, spec: ListSpec<S>): ListState<S> {
  const sort = (spec.sorts as readonly string[]).includes(one(sp.sort)) ? (one(sp.sort) as S) : spec.defaultSort;
  const dirRaw = one(sp.dir);
  const dir = dirRaw === "asc" || dirRaw === "desc" ? dirRaw : spec.defaultDir ?? "asc";
  const sizeRaw = Number(one(sp.size));
  const size = (PAGE_SIZES as readonly number[]).includes(sizeRaw) ? sizeRaw : spec.defaultSize ?? 25;
  const pageRaw = Math.floor(Number(one(sp.page)));
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.min(pageRaw, 100000) : 1;
  const filters: Record<string, string> = {};
  for (const [key, allowed] of Object.entries(spec.filters ?? {})) {
    const v = one(sp[key]);
    filters[key] = allowed.includes(v) ? v : "";
  }
  return { q: one(sp.q).trim().slice(0, 100), sort, dir, page, size, filters };
}

/** Query object for a link: the current state with `patch` applied; defaults are omitted to keep URLs short. */
export function listQuery(state: ListState, spec: ListSpec, patch: Partial<Record<string, string | number | null>>, extra: Record<string, string> = {}) {
  const next: Record<string, string | number | null | undefined> = { q: state.q, sort: state.sort, dir: state.dir, page: state.page, size: state.size, ...state.filters, ...patch };
  // Changing the search, sort, filters or page size starts again from page 1 unless the patch sets a page.
  if (!("page" in patch)) next.page = 1;
  const query: Record<string, string> = { ...extra };
  for (const [k, v] of Object.entries(next)) {
    if (v === null || v === undefined || v === "") continue;
    if (k === "q" || k in (spec.filters ?? {})) { query[k] = String(v); continue; }
    if (k === "sort" && v === spec.defaultSort && (next.dir ?? "asc") === (spec.defaultDir ?? "asc")) continue;
    if (k === "dir" && next.sort === spec.defaultSort && v === (spec.defaultDir ?? "asc")) continue;
    if (k === "page" && Number(v) <= 1) continue;
    if (k === "size" && Number(v) === (spec.defaultSize ?? 25)) continue;
    query[k] = String(v);
  }
  return query;
}

export type Page<T> = { rows: T[]; total: number; page: number; pageCount: number; from: number; to: number };

/** In-memory pagination for bounded lists (catalogs). Clamps an out-of-range page to the last one. */
export function paginate<T>(all: readonly T[], page: number, size: number): Page<T> {
  const total = all.length;
  const pageCount = Math.max(1, Math.ceil(total / size));
  const p = Math.min(page, pageCount);
  const start = (p - 1) * size;
  const rows = all.slice(start, start + size);
  return { rows, total, page: p, pageCount, from: total ? start + 1 : 0, to: start + rows.length };
}

/** Same shape for a page the database already cut with LIMIT/OFFSET. */
export function pageOf<T>(rows: T[], total: number, page: number, size: number): Page<T> {
  const pageCount = Math.max(1, Math.ceil(total / size));
  const start = (page - 1) * size;
  return { rows, total, page, pageCount, from: total ? start + 1 : 0, to: start + rows.length };
}

type Cmp = string | number | null | undefined;
/** Stable sort by an accessor map; numbers compare numerically, text case-insensitively and with natural order (RM2 < RM10). */
export function sortRows<T>(rows: readonly T[], by: Record<string, (row: T) => Cmp>, sort: string, dir: "asc" | "desc") {
  const get = by[sort];
  if (!get) return [...rows];
  const sign = dir === "asc" ? 1 : -1;
  return rows
    .map((row, i) => ({ row, i, v: get(row) }))
    .sort((a, b) => {
      const x = a.v, y = b.v;
      if (x == null && y == null) return a.i - b.i;
      if (x == null) return 1;
      if (y == null) return -1;
      const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "en", { numeric: true, sensitivity: "base" });
      return c ? c * sign : a.i - b.i;
    })
    .map((x) => x.row);
}

/** Every whitespace-separated term must appear somewhere in the haystack (case-insensitive). */
export function matchesSearch(q: string, ...fields: (string | null | undefined)[]) {
  if (!q) return true;
  const hay = fields.filter(Boolean).join(" ").toLowerCase();
  return q.toLowerCase().split(/\s+/).every((term) => hay.includes(term));
}

/** Escapes % _ \ so user text is matched literally inside an ILIKE pattern. */
export const likeTerm = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;
