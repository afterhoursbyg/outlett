import { createContext, useContext } from "react";
import type { BillingAppMode, BillingPermission } from "@outlett/auth/billing-permissions";

export type BillingSession = {
  outletSlug: string; outletName: string; subOutlet: { id: string; name: string }; locations: { id: string; name: string }[];
  userName: string; roleLabel: string; allowed: BillingPermission[];
  mode: BillingAppMode;
};

const SessionContext = createContext<BillingSession | null>(null);
export const BillingSessionProvider = SessionContext.Provider;

export function useBilling() {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useBilling must be used inside the outlet layout.");
  return { ...session, base: `/outlet/${session.outletSlug}`, can: (p: BillingPermission) => session.allowed.includes(p) };
}
