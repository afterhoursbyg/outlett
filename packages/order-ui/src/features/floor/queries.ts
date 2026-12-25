import { useQuery } from "@tanstack/react-query";
import type { FloorTable, LiveOrder, RunningOrder } from "@outlett/types/billing";
import { useBilling } from "../../shared/outlet-session";
import { billingKeys, getOutletJson } from "../../shared/outlet-api";

export function useFloor() {
  const s = useBilling();
  return useQuery({ queryKey: billingKeys.floor(s), queryFn: ({ signal }) => getOutletJson<{ tables: FloorTable[]; others: RunningOrder[] }>(s.outletSlug, "floor", signal), enabled: s.dineInEnabled, staleTime: 5_000, refetchInterval: s.can("order:take") ? 30_000 : false });
}

export function useLiveOrders() {
  const s = useBilling();
  return useQuery({ queryKey: billingKeys.live(s), queryFn: ({ signal }) => getOutletJson<LiveOrder[]>(s.outletSlug, "live", signal), staleTime: 5_000 });
}
