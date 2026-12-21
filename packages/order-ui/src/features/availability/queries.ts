import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AvailabilityItem } from "@outlett/types/billing";
import { notify } from "@ui/toast";
import { useBilling } from "../../shared/outlet-session";
import { billingKeys, getOutletJson } from "../../shared/outlet-api";
import { setItemAvailabilityAction } from "./api";

export function useItemAvailability(enabled = true) {
  const s = useBilling();
  return useQuery({ queryKey: billingKeys.availability(s), queryFn: ({ signal }) => getOutletJson<AvailabilityItem[]>(s.outletSlug, "availability", signal), staleTime: 5_000, enabled });
}

/** Item on/off flips at once on screen and rolls back if the server refuses. */
export function useSetItemAvailability() {
  const s = useBilling();
  const client = useQueryClient();
  const key = billingKeys.availability(s);
  return useMutation({
    mutationKey: [...billingKeys.all(s), "mutation", "availability"],
    mutationFn: async (v: { id: string; active: boolean }) => {
      const result = await setItemAvailabilityAction(s.outletSlug, v.id, v.active);
      if (!result.ok) throw new Error(result.message);
      return result;
    },
    onMutate: async (v) => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<AvailabilityItem[]>(key);
      client.setQueryData<AvailabilityItem[]>(key, (items) => items?.map((i) => (i.id === v.id ? { ...i, active: v.active } : i)));
      return { previous };
    },
    onError: (error, _v, context) => { client.setQueryData(key, context?.previous); notify(error.message); },
    onSettled: () => client.invalidateQueries({ queryKey: billingKeys.menu(s) }),
  });
}
