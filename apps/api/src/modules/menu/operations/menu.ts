import { notifyBillingChange } from "../../billing/changes";
import { setDineInQr } from "../services/dine-in-menu";
import { z } from "zod";

import { ApiProblem } from "../../../server/errors";
import { ServiceError } from "@outlett/auth/context";
import { requireOutletContext } from "../../auth/session";
import { changeMenuTax, changeMenuVariant, createMenuCategory, createMenuItem, createMenuTax, deleteMenuCategory, deleteMenuItem, renameMenuCategory, reorderMenu, saveRecipe, setMenuItemActive, updateMenuItem } from "../services/menu";
import { menuCategorySchema, menuItemSchema, menuTaxChangeSchema, menuTaxSchema, menuVariantChangeSchema, recipeSchema } from "@outlett/validators/inventory";

import type { ActionState } from "../../../server/action-state";

async function run(fn: () => Promise<string>, outletId?: string): Promise<ActionState> {
  try {
    const message = await fn();
    if (outletId) notifyBillingChange(outletId, "menu");
    return { ok: true, message, at: Date.now() };
  } catch (error) {
    if (error instanceof ApiProblem) throw error;
    if (error instanceof ServiceError) return { ok: false, message: error.message, at: Date.now() };
    console.error(error);
    return { ok: false, message: "Something went wrong. Nothing was saved.", at: Date.now() };
  }
}

const invalid = (message?: string): ActionState => ({ ok: false, message: message ?? "Check the form and try again.", at: Date.now() });

export async function createMenuTaxAction(outletSlug: string, input: unknown): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = menuTaxSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  return run(async () => {
    await createMenuTax(ctx, parsed.data);
    return `${parsed.data.name} added.`;
  });
}

export async function changeMenuTaxAction(outletSlug: string, input: unknown): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = menuTaxChangeSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  return run(() => changeMenuTax(ctx, parsed.data), ctx.outletId);
}

export async function createMenuItemAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = menuItemSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  return run(async () => {
    await createMenuItem(ctx, parsed.data);
    return `${parsed.data.name} added to the menu.`;
  }, ctx.outletId);
}

export async function updateMenuItemAction(outletSlug: string, menuItemId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = menuItemSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  return run(async () => {
    const expectedUpdate = formData.get("expectedUpdate");
    await updateMenuItem(ctx, menuItemId, parsed.data, typeof expectedUpdate === "string" ? expectedUpdate : undefined);
    return `${parsed.data.name} saved.`;
  }, ctx.outletId);
}

export async function changeMenuVariantAction(outletSlug: string, change: unknown) {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = menuVariantChangeSchema.safeParse(change);
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  return run(async () => {
    await changeMenuVariant(ctx, parsed.data);
    return parsed.data.kind === "delete" ? "Variant deleted." : "Variant saved.";
  }, ctx.outletId);
}

export async function toggleMenuItemAction(outletSlug: string, menuItemId: string, active: boolean): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => {
    const name = await setMenuItemActive(ctx, menuItemId, active);
    return active ? `${name} is back on the menu.` : `${name} taken off the menu.`;
  }, ctx.outletId);
}

export async function deleteMenuItemAction(outletSlug: string, menuItemId: string): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => {
    const name = await deleteMenuItem(ctx, menuItemId);
    return `${name} deleted.`;
  }, ctx.outletId);
}

export async function saveRecipeAction(outletSlug: string, menuItemId: string, lines: { itemId: string; qty: string }[]): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = recipeSchema.safeParse({ lines });
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  return run(async () => {
    const r = await saveRecipe(ctx, menuItemId, parsed.data);
    return r.lines ? `Recipe for ${r.name} saved (${r.lines} ingredient${r.lines === 1 ? "" : "s"}).` : `Recipe for ${r.name} cleared.`;
  });
}

export async function createMenuCategoryAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = menuCategorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  return run(async () => {
    await createMenuCategory(ctx, parsed.data.name);
    return `${parsed.data.name} added.`;
  }, ctx.outletId);
}

export async function renameMenuCategoryAction(outletSlug: string, id: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = menuCategorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  return run(async () => {
    await renameMenuCategory(ctx, id, parsed.data.name);
    return `Renamed to ${parsed.data.name}.`;
  }, ctx.outletId);
}

export async function deleteMenuCategoryAction(outletSlug: string, id: string): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => `${await deleteMenuCategory(ctx, id)} deleted.`, ctx.outletId);
}

const orderSchema = z.array(z.uuid()).min(1).max(5000);

/** Saves the drag-and-drop order of menu items or categories; the billing app follows it. */
export async function reorderMenuAction(outletSlug: string, kind: "items" | "categories", ids: string[]): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = orderSchema.safeParse(ids);
  if (!parsed.success || (kind !== "items" && kind !== "categories")) return invalid("Could not save the order. Refresh and try again.");
  return run(async () => {
    await reorderMenu(ctx, kind, parsed.data);
    return "Order saved.";
  }, ctx.outletId);
}

export async function setDineInQrAction(outletSlug: string, enabled: boolean) {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => {
    await setDineInQr(ctx, enabled);
    return enabled ? "Dine-in QR is on." : "Dine-in QR is off.";
  });
}
