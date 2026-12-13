import type { ListSpec } from "./list-params";

export const wastageSpec = {
  sorts: ["date", "item", "reason", "qty", "value", "status"],
  defaultSort: "date",
  defaultDir: "desc",
  filters: {
    status: ["POSTED", "PENDING_APPROVAL", "CANCELLED"],
    reason: ["SPOILAGE", "EXPIRY", "BREAKAGE", "SAMPLE", "STAFF_MEAL", "OTHER"],
  },
} as const satisfies ListSpec;
