import type { ListSpec } from "./list-params";

export const transferSpec = {
  sorts: ["date", "no", "value"],
  defaultSort: "date",
  defaultDir: "desc",
  filters: { type: ["KITCHEN", "SUB_OUTLET"], status: ["ACCEPTED", "REJECTED"] },
} as const satisfies ListSpec;
