export type RecordKind = "item" | "category" | "unit" | "supplier" | "sub_outlet" | "member" | "sale" | "menu_item" | "menu_category";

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
