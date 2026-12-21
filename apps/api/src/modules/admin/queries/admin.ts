import { getAdminOverview } from "../repositories/overview";
import { parseList, type ListSpec } from "@core/lib/list-params";
import { requirePlatformAdmin } from "../../auth/session";

import { searchRecord } from "../../../server/search";
const adminSpec = {
  sorts: ["name", "code", "status"],
  defaultSort: "name",
  filters: { status: ["ACTIVE", "SUSPENDED", "DISABLED"] },
} as const satisfies ListSpec;

export async function loadAdminData(query: ReturnType<typeof searchRecord>) {
  const searchParams = query;
  const state = parseList(searchParams, adminSpec);
  const session = await requirePlatformAdmin();
  const data = await getAdminOverview();
  return { data, state, session: { user: { name: session.user.name, email: session.user.email } } };
}

export type AdminData = Awaited<ReturnType<typeof loadAdminData>>;
