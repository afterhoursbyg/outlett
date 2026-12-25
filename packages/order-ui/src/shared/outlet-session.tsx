import { createContext, useContext } from "react";
import { ORDER_TYPE_PERMISSION, type BillingAppMode, type BillingPermission } from "@outlett/auth/billing-permissions";

export type BillingSession = {
  outletSlug: string; outletName: string; subOutlet: { id: string; name: string; dineInEnabled: boolean; pickupEnabled: boolean; deliveryEnabled: boolean; liveViewEnabled: boolean }; locations: { id: string; name: string }[];
  userName: string; roleLabel: string; allowed: BillingPermission[];
  mode: BillingAppMode;
};

const SessionContext = createContext<BillingSession | null>(null);
export const BillingSessionProvider = SessionContext.Provider;

export function useBilling() {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useBilling must be used inside the outlet layout.");
  const can = (permission: BillingPermission) => session.allowed.includes(permission);
  const dineInEnabled = session.subOutlet.dineInEnabled !== false;
  const kotEnabled = dineInEnabled;
  const liveViewEnabled = session.subOutlet.liveViewEnabled !== false;
  const pickupEnabled = session.subOutlet.pickupEnabled !== false;
  const deliveryEnabled = session.subOutlet.deliveryEnabled !== false;
  const enabledOrderTypes = { DINE_IN: dineInEnabled, TAKEAWAY: pickupEnabled, DELIVERY: deliveryEnabled };
  const canStartOrder = (type: keyof typeof ORDER_TYPE_PERMISSION) =>
    enabledOrderTypes[type] && (session.mode === "pos" || type === "DINE_IN") && can(ORDER_TYPE_PERMISSION[type]);
  const defaultOrderType = (["TAKEAWAY", "DINE_IN", "DELIVERY"] as const).find(canStartOrder);
  return { ...session, base: `/outlet/${session.outletSlug}`, can, dineInEnabled, pickupEnabled, deliveryEnabled, liveViewEnabled, kotEnabled, canStartOrder, defaultOrderType };
}
