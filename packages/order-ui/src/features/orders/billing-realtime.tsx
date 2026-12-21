import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useOutletEvents } from "@outlett/api-client/realtime";
import { useBilling } from "../../shared/outlet-session";
import { billingKeys } from "../../shared/outlet-api";

export function BillingRealtime() {
  const { outletSlug, mode } = useBilling();
  const client = useQueryClient();
  const invalidate = useCallback((change?: "orders" | "menu") => {
    void client.invalidateQueries({
      queryKey: billingKeys.outlet(outletSlug),
      predicate: ({ queryKey }) => change
        ? queryKey[3] === change
        : queryKey[3] === "orders" || queryKey[3] === "menu",
    });
  }, [client, outletSlug]);

  useOutletEvents(outletSlug, mode, invalidate);
  return null;
}
