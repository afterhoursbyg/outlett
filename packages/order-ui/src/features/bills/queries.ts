import { useQuery } from "@tanstack/react-query";
import type { Page } from "@core/lib/list-params";
import type { OrderRow } from "@outlett/types/billing";
import { useBilling } from "../../shared/outlet-session";
import { billingKeys, getOutletJson } from "../../shared/outlet-api";

/** One page of the Orders screen. `filters` are the submitted search fields plus tab, sort and page; empty ones are left out of the request. */
export function useOrderSearch(filters: Record<string, string>) {
  const s = useBilling();
  const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v.trim() !== "")).toString();
  // The page before stays on screen while the next one loads, so the table does not jump.
  return useQuery({ queryKey: billingKeys.bills(s, query || "default"), queryFn: ({ signal }) => getOutletJson<Page<OrderRow>>(s.outletSlug, `bills${query ? `?${query}` : ""}`, signal), staleTime: 10_000, placeholderData: (previous, query) =>
    query?.queryKey[1] === s.outletSlug && query.queryKey[2] === s.subOutlet.id ? previous : undefined });
}
