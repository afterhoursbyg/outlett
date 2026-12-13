export type InventoryInsights = {
  today: string;
  stockValue: string;
  /** Stock value at the end of each of the last 30 business days, at movement cost. */
  valueTrend: { day: string; value: string }[];
  /** Value moved into and out of stock per day, last 14 days. */
  flow: { day: string; inflow: string; outflow: string }[];
  /** Where stock went in the last 30 days, by movement kind. */
  outflowByKind: { label: string; value: string }[];
  byCategory: { label: string; value: string }[];
  /** Stock value of every raw material on hand, largest first. */
  byItem: { label: string; value: string; hint: string; category: string }[];
  health: { inStock: number; low: number; out: number };
  /** Low or soon-to-run-out raw materials, worst first. */
  attention: { id: string; code: string; name: string; unit: string; qty: string; alert: string; par: string | null; dailyUse: string; daysCover: number | null; status: "out" | "low" | "soon" }[];
  idle: { count: number; value: string; names: string[] };
  wastage30: string;
  purchases30: string;
  lastClosing: string | null;
  incoming: number;
};
