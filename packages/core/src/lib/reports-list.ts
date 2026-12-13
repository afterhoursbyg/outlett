import type { ListSpec } from "./list-params";

export const movementTypes: readonly string[] = [
  "OPENING", "PURCHASE", "PURCHASE_RETURN", "TRANSFER_OUT", "TRANSFER_IN",
  "TRANSIT_RETURN", "KITCHEN_ISSUE", "WASTAGE", "ADJUSTMENT", "COUNT_VARIANCE",
];

export const ledgerSpec = {
  sorts: ["date", "type", "item", "qty", "cost", "value"],
  defaultSort: "date",
  defaultDir: "desc",
} as const satisfies ListSpec;
