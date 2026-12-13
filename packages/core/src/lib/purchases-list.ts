import type { ListSpec } from "./list-params";

export const purchaseSpec = {
  sorts: ["date", "total", "items"],
  defaultSort: "date",
  defaultDir: "desc",
  filters: { period: ["month", "last-month", "90d"] },
} as const satisfies ListSpec;
