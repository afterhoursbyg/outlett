import { EventEmitter } from "node:events";
import { afterResponse } from "../../server/request-context";

export type BillingChange = "orders" | "menu" | "session";
type Listener = (outletId: string, change: BillingChange) => void;
const changes = new EventEmitter<{ change: Parameters<Listener> }>();

export function onBillingChange(listener: Listener) {
  changes.on("change", listener);
  return () => { changes.off("change", listener); };
}

export function notifyBillingChange(outletId: string, change: BillingChange) {
  afterResponse(async () => { changes.emit("change", outletId, change); });
}
