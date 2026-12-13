import type { SearchParams } from "@core/lib/list-params";

export function searchRecord(request: Request): SearchParams {
  const query = new URL(request.url).searchParams;
  const entries = [...new Set(query.keys())].map((name) => {
    const values = query.getAll(name);
    return [name, values.length > 1 ? values : values[0]];
  });
  return Object.fromEntries(entries);
}
