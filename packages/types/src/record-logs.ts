export const recordKinds = [
  "stock", "item", "category", "unit", "supplier", "sub_outlet", "member", "sale", "menu_item", "menu_variant", "menu_category",
  "transfer", "wastage", "closing", "table", "table_changes", "outlet", "menu_settings", "outlet_activity",
] as const;
export type RecordKind = (typeof recordKinds)[number];

export type LogChange = { label: string; from?: string; to?: string };

export type RecordLog = {
  id: string;
  /** created | edited | deleted | status: drives the colour of the timeline dot. */
  tone: "created" | "edited" | "deleted" | "status";
  title: string;
  actor: string;
  at: string;
  reason: string | null;
  changes: LogChange[];
};
