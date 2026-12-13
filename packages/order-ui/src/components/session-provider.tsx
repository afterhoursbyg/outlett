"use client";

import { BillingSessionProvider, type BillingSession } from "../lib/billing-client";

/** Makes the signed-in person's billing session (outlet, sub-outlet, permissions, layout) available to every screen. */
export function SessionProvider({ value, children }: { value: BillingSession; children: React.ReactNode }) {
  return <BillingSessionProvider value={value}>{children}</BillingSessionProvider>;
}
