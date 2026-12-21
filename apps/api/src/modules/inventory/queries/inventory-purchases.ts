import { missing } from "../../../server/http";

import { todayIST } from "@core/lib/format";
import { parseList } from "@core/lib/list-params";
import { can } from "@outlett/auth/permissions";
import { requireOutletContext } from "../../auth/session";
import { listItems } from "../services/items";
import { listPurchaseArchives, listPurchaseDays } from "../services/purchases";
import { purchaseSpec } from "@core/lib/purchases-list";
import { listIssueReceivers } from "../services/transfers";

import { searchRecord } from "../../../server/search";

export async function loadPurchasesData(routeParams: { outletSlug: string }, query: ReturnType<typeof searchRecord>) {
  const params = routeParams;
  const { outletSlug } = params;
  const state = parseList(query, purchaseSpec);
  const { access, ctx, outletStock, subOutlets } = await requireOutletContext(outletSlug, "outlet-stock");
  if (!can(access.role, "purchase:post") && !can(access.role, "purchase:read")) missing();

  const today = todayIST();
  const archives = await listPurchaseArchives(ctx);
  const archive = archives.find((location) => location.id === query.archive);
  const readContext = archive ? { ...ctx, subOutletId: archive.id } : ctx;
  const [{ page, month }, items] = await Promise.all([listPurchaseDays(readContext, state, today), listItems(ctx, { activeOnly: true })]);
  const canWrite = !archive && !ctx.isPlatformAdmin && can(access.role, "purchase:post");
  // People who can receive an issued purchase (Billers, Waiters, Staff by sub-outlet).
  const receivers = canWrite && can(access.role, "transfer:send") ? await listIssueReceivers(ctx) : [];
  return { archive, ctx: { role: ctx.role, isPlatformAdmin: ctx.isPlatformAdmin, userId: ctx.userId }, access, items, state, outletSlug, today, subOutlets, receivers, outletStock, archives, canWrite, month, page };
}

export type PurchasesData = Awaited<ReturnType<typeof loadPurchasesData>>;
