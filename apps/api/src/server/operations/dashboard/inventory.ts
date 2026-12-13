import { cookies } from "next/headers";
import { z } from "zod";

import { ServiceError } from "@outlett/auth/context";
import { requireOutletContext, subOutletCookie } from "../../session";
import {
  createCategory,
  createUnit,
  deleteCategory,
  deleteUnit,
  renameCategory,
  updateUnit,
} from "@outlett/services/catalog";
import { createItem, deleteItem, setItemActive, updateItem } from "@outlett/services/items";
import { createAndPostPurchase, editPurchaseDay, getPurchaseDayLines, getPurchaseDayLogs, listPurchaseArchives } from "@outlett/services/purchases";
import { closeDay, reopenDay } from "@outlett/services/closing";
import { createSubOutlet, deleteSubOutlet, renameSubOutlet, setProductStockEnabled, setSubOutletActive } from "@outlett/services/sub-outlets";
import { createSupplier, setSupplierActive, updateSupplier, validateQrImage } from "@outlett/services/suppliers";
import { getRecordLogs, type RecordKind } from "@outlett/services/record-logs";
import { acceptTransfer, confirmReturn, rejectTransfer, respondToIssue, sendProductTransfer, sendToSubOutlet } from "@outlett/services/transfers";
import { getNotifications } from "@outlett/services/notifications";
import { decideWastage, logWastage } from "@outlett/services/wastage";
import { categorySchema, itemSchema, itemUpdateSchema, purchaseDayEditSchema, purchaseSchema, subOutletSchema, subOutletTransferSchema, supplierSchema, unitSchema, wastageSchema } from "@outlett/validators/inventory";

import type { ActionState } from "./inventory-state";

function zodMessage(error: z.ZodError) {
  const issue = error.issues[0];
  const field = issue?.path.filter((p) => typeof p !== "number").join(" ");
  return issue ? `${field ? `${field}: ` : ""}${issue.message}` : "Check the form and try again.";
}

async function run(fn: () => Promise<string>): Promise<ActionState> {
  try {
    const message = await fn();
    return { ok: true, message, at: Date.now() };
  } catch (error) {
    if (error instanceof ServiceError) return { ok: false, message: error.message, at: Date.now() };
    console.error(error);
    return { ok: false, message: "Something went wrong. Nothing was saved.", at: Date.now() };
  }
}

export async function createItemAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = itemSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return run(async () => {
    await createItem(ctx, parsed.data);
    return `${parsed.data.name} added${parsed.data.openingQty ? " with opening stock" : ""}.`;
  });
}

export async function toggleItemAction(outletSlug: string, itemId: string, active: boolean) {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => {
    await setItemActive(ctx, itemId, active);
    return active ? "Raw material activated." : "Raw material deactivated.";
  });
}

function supplierFields(formData: FormData) {
  return { ...Object.fromEntries([...formData.entries()].filter(([k, v]) => typeof v === "string" && k !== "itemIds")), itemIds: formData.getAll("itemIds").map(String) };
}

async function qrFromForm(formData: FormData) {
  const file = formData.get("paymentQr");
  if (!(file instanceof File) || file.size === 0) return null;
  return validateQrImage({ type: file.type, bytes: Buffer.from(await file.arrayBuffer()) });
}

export async function createSupplierAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = supplierSchema.safeParse(supplierFields(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return run(async () => {
    await createSupplier(ctx, parsed.data, await qrFromForm(formData));
    return `${parsed.data.name} added.`;
  });
}

export async function updateSupplierAction(outletSlug: string, supplierId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = supplierSchema.safeParse(supplierFields(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return run(async () => {
    await updateSupplier(ctx, supplierId, parsed.data, await qrFromForm(formData), formData.get("removeQr") === "on");
    return `${parsed.data.name} saved.`;
  });
}

export async function toggleSupplierAction(outletSlug: string, supplierId: string, active: boolean) {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => {
    await setSupplierActive(ctx, supplierId, active);
    return active ? "Vendor restored." : "Vendor archived.";
  });
}

export async function postPurchaseAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug, "outlet-stock");
  let lines: unknown = [];
  try { lines = JSON.parse(String(formData.get("lines") ?? "[]")); } catch { /* validated below */ }
  const parsed = purchaseSchema.safeParse({ ...Object.fromEntries(formData), lines });
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return run(async () => {
    const result = await createAndPostPurchase(ctx, parsed.data);
    if (result.duplicate) return "This purchase was already posted.";
    const count = `${parsed.data.lines.length} item${parsed.data.lines.length === 1 ? "" : "s"}`;
    return result.issued ? `Purchase of ${count} posted to Outlet Store and sent to ${result.issued.receiver} at ${result.issued.destination} (${result.issued.transferNo}). It joins their stock when they accept it.` : `Purchase of ${count} posted to Outlet Store stock.`;
  });
}

export async function editPurchaseDayAction(outletSlug: string, date: string, lines: unknown): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug, "outlet-stock");
  const parsed = purchaseDayEditSchema.safeParse({ date, lines });
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return run(async () => {
    const result = await editPurchaseDay(ctx, parsed.data);
    return result.changed ? "Purchase updated and stock corrected." : "Nothing was changed.";
  });
}

export async function loadPurchaseDayLinesAction(outletSlug: string, date: string) {
  const { ctx } = await requireOutletContext(outletSlug, "outlet-stock");
  try { return { ok: true as const, lines: await getPurchaseDayLines(ctx, date) }; }
  catch (error) { return { ok: false as const, message: error instanceof ServiceError ? error.message : "Could not load the purchases." }; }
}

export async function loadPurchaseDayLogsAction(outletSlug: string, date: string, archiveId?: string) {
  const { ctx } = await requireOutletContext(outletSlug, "outlet-stock");
  try {
    const archive = archiveId && (await listPurchaseArchives(ctx)).find((location) => location.id === archiveId);
    if (archiveId && !archive) return { ok: false as const, message: "Purchase archive not found." };
    return { ok: true as const, logs: await getPurchaseDayLogs(archive ? { ...ctx, subOutletId: archive.id } : ctx, date) };
  }
  catch (error) { return { ok: false as const, message: error instanceof ServiceError ? error.message : "Could not load the logs." }; }
}

export async function logWastageAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = wastageSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return run(async () => {
    const result = await logWastage(ctx, parsed.data);
    if (result.status === "DUPLICATE") return "This entry was already saved.";
    // Staff never see money, so their message talks about approval only.
    if (result.staffRequest) return "Sent for approval. An inventory manager, manager or owner checks it before anything leaves your stock.";
    return result.status === "PENDING_APPROVAL" ? "Saved. The value is above the approval threshold, so an owner must approve it before stock moves." : "Wastage posted.";
  });
}

export async function decideWastageAction(outletSlug: string, wastageId: string, approve: boolean) {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => {
    await decideWastage(ctx, wastageId, approve);
    return approve ? "Approved and posted." : "Rejected. No stock moved.";
  });
}

/* Items --------------------------------------------------------------------- */

export async function updateItemAction(outletSlug: string, itemId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = itemUpdateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return run(async () => {
    await updateItem(ctx, itemId, parsed.data);
    return `${parsed.data.name} saved.`;
  });
}

export async function deleteItemAction(outletSlug: string, itemId: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => {
    const result = await deleteItem(ctx, itemId);
    return result.mode === "removed" ? "Raw material deleted." : "Raw material deleted. Its past purchases, transfers and closings are kept for your records.";
  });
}

/* Categories ------------------------------------------------------------------ */

export async function createCategoryAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = categorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return run(async () => {
    await createCategory(ctx, parsed.data);
    return `Category "${parsed.data.name}" added.`;
  });
}

export async function renameCategoryAction(outletSlug: string, categoryId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = categorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return run(async () => {
    await renameCategory(ctx, categoryId, parsed.data);
    return "Category renamed.";
  });
}

export async function deleteCategoryAction(outletSlug: string, categoryId: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => {
    await deleteCategory(ctx, categoryId);
    return "Category deleted.";
  });
}

/* Units ----------------------------------------------------------- */

export async function createUnitAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = unitSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return run(async () => {
    await createUnit(ctx, parsed.data);
    return `Unit "${parsed.data.symbol}" added.`;
  });
}

export async function updateUnitAction(outletSlug: string, unitId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = unitSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return run(async () => {
    await updateUnit(ctx, unitId, parsed.data);
    return "Unit saved.";
  });
}

export async function deleteUnitAction(outletSlug: string, unitId: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => {
    await deleteUnit(ctx, unitId);
    return "Unit deleted.";
  });
}

/* Sub-outlets ---------------------------------------------------------------- */

/** Switches the sub-outlet this browser works in (remembered per outlet). */
export async function selectSubOutletAction(outletSlug: string, subOutletId: string) {
  const { access, subOutlets } = await requireOutletContext(outletSlug);
  if (!subOutlets.some((s) => s.id === subOutletId)) return { ok: false, message: "That sub-outlet is not available.", at: Date.now() };
  (await cookies()).set(subOutletCookie(access.outletId), subOutletId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });

  return { ok: true, message: "", at: Date.now() };
}

export async function createSubOutletAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = subOutletSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return run(async () => {
    await createSubOutlet(ctx, parsed.data);
    return `${parsed.data.name} added.`;
  });
}

export async function renameSubOutletAction(outletSlug: string, subOutletId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = subOutletSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return run(async () => {
    await renameSubOutlet(ctx, subOutletId, parsed.data);
    return "Renamed.";
  });
}

export async function toggleSubOutletAction(outletSlug: string, subOutletId: string, active: boolean) {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => {
    await setSubOutletActive(ctx, subOutletId, active);
    return active ? "Sub-outlet activated." : "Sub-outlet deactivated.";
  });
}

export async function deleteSubOutletAction(outletSlug: string, subOutletId: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => {
    await deleteSubOutlet(ctx, subOutletId);
    return "Sub-outlet deleted.";
  });
}

/* Transfers ------------------------------------------------------------------ */

function linesFrom(formData: FormData) {
  try { return JSON.parse(String(formData.get("lines") ?? "[]")); } catch { return []; }
}

export async function sendTransferAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug, "outlet-stock");
  const parsed = subOutletTransferSchema.safeParse({ ...Object.fromEntries(formData), lines: linesFrom(formData) });
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return run(async () => {
    const result = await sendToSubOutlet(ctx, parsed.data);
    return result.duplicate ? "Already issued." : `${result.transferNo} sent to ${result.receiver} at ${result.destination}. It joins their stock when ${result.receiver} accepts it.`;
  });
}

/** Products from the selected sub-outlet to another sub-outlet; the receiver accepts or rejects. */
export async function sendProductTransferAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = subOutletTransferSchema.safeParse({ ...Object.fromEntries(formData), lines: linesFrom(formData) });
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return run(async () => {
    const result = await sendProductTransfer(ctx, parsed.data);
    return result.duplicate ? "Already sent." : `${result.transferNo} sent to ${result.destination}. It joins their stock once they accept it.`;
  });
}

export async function acceptTransferAction(outletSlug: string, transferId: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => {
    const result = await acceptTransfer(ctx, transferId);
    return `${result.transferNo} accepted and added to your stock.`;
  });
}

export async function rejectTransferAction(outletSlug: string, transferId: string, reason: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => {
    const result = await rejectTransfer(ctx, transferId, reason);
    return `${result.transferNo} rejected. The stock went back to the sender.`;
  });
}

/* Closing -------------------------------------------------------------------- */

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

export async function closeDayAction(outletSlug: string, date: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  if (!isDate(date)) return { ok: false, message: "Pick a valid date.", at: Date.now() };
  return run(async () => {
    const result = await closeDay(ctx, date);
    return `${result.name} closed for ${date}. Tomorrow opens with today's closing stock.`;
  });
}

export async function reopenDayAction(outletSlug: string, date: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  if (!isDate(date)) return { ok: false, message: "Pick a valid date.", at: Date.now() };
  return run(async () => {
    const result = await reopenDay(ctx, date);
    return `${result.name} reopened from ${date}.`;
  });
}

/** Read-only: the live notification list for the bell panel. */
export async function getNotificationsAction(outletSlug: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  try {
    return { ok: true as const, items: await getNotifications(ctx) };
  } catch (error) {
    if (error instanceof ServiceError) return { ok: false as const, message: error.message, items: [] };
    console.error(error);
    return { ok: false as const, message: "Couldn't load notifications.", items: [] };
  }
}

export async function setProductStockAction(outletSlug: string, subOutletId: string, enabled: boolean) {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => {
    await setProductStockEnabled(ctx, subOutletId, enabled);
    return enabled ? "Product stock turned on." : "Product stock turned off.";
  });
}

/** Change history for one record, for the Logs side panel. Read-only, so platform admins may open it too. */
export async function loadRecordLogsAction(outletSlug: string, kind: RecordKind, id: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  try { return { ok: true as const, logs: await getRecordLogs(ctx, kind, id) }; }
  catch (error) { return { ok: false as const, message: error instanceof ServiceError ? error.message : "Could not load the logs." }; }
}

const rejectsSchema = z.array(z.object({ lineId: z.uuid(), qty: z.string().regex(/^\d{1,11}(\.\d{1,3})?$/, "Enter a valid quantity to reject") })).max(200);

/** The named receiver accepts an issue, rejecting some quantities (which wait as a return) if needed. */
export async function respondToIssueAction(outletSlug: string, transferId: string, rejects: unknown, reason?: string): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = rejectsSchema.safeParse(rejects);
  if (!parsed.success || !z.uuid().safeParse(transferId).success) return { ok: false, message: parsed.error ? zodMessage(parsed.error) : "Invalid transfer.", at: Date.now() };
  return run(async () => {
    const r = await respondToIssue(ctx, transferId, parsed.data, reason);
    if (!r.returned) return `${r.transferNo} accepted and added to your stock.`;
    return r.accepted
      ? `${r.transferNo}: the rest is in your stock. The rejected items are waiting for the store to confirm the return.`
      : `${r.transferNo} rejected. The items are waiting for the store to confirm the return.`;
  });
}

/** Inventory manager, manager or owner: the rejected items came back (confirm) or did not (decline). */
export async function confirmReturnAction(outletSlug: string, transferId: string, confirm: boolean, note?: string): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  if (!z.uuid().safeParse(transferId).success) return { ok: false, message: "Invalid transfer.", at: Date.now() };
  return run(async () => {
    const r = await confirmReturn(ctx, transferId, confirm, note);
    return confirm ? `Return for ${r.transferNo} confirmed. The items are back in Outlet Store.` : `Return for ${r.transferNo} declined. The sub-outlet keeps the items.`;
  });
}
