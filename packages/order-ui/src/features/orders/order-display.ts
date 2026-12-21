import type { OrderType } from "@outlett/types/billing";

export const typeLabel: Record<OrderType, string> = {
  DINE_IN: "Dine In",
  TAKEAWAY: "Pick Up",
  DELIVERY: "Delivery",
};

/** Quantities carry up to three decimals. */
export const round3 = (n: number) => Math.round(n * 1000) / 1000;

export const MODES = [
  ["cash", "Cash"],
  ["upi", "UPI"],
  ["card", "Card"],
  ["other", "Other"],
] as const;
