import { requireOutletContext } from "../../auth/session";
import { createCategory, createUnit, deleteCategory, deleteUnit, renameCategory, updateUnit } from "../services/catalog";
import { createItem, deleteItem, setItemActive, updateItem } from "../services/items";
import { categorySchema, itemSchema, itemUpdateSchema, unitSchema } from "@outlett/validators/inventory";
import { runAction, zodMessage, type ActionState } from "../../../server/action-state";

export async function createItemAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = itemSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return runAction(async () => {
    await createItem(ctx, parsed.data);
    return `${parsed.data.name} added${parsed.data.openingQty ? " with opening stock" : ""}.`;
  });
}

export async function toggleItemAction(outletSlug: string, itemId: string, active: boolean) {
  const { ctx } = await requireOutletContext(outletSlug);
  return runAction(async () => {
    await setItemActive(ctx, itemId, active);
    return active ? "Raw material activated." : "Raw material deactivated.";
  });
}

export async function updateItemAction(outletSlug: string, itemId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = itemUpdateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return runAction(async () => {
    await updateItem(ctx, itemId, parsed.data);
    return `${parsed.data.name} saved.`;
  });
}

export async function deleteItemAction(outletSlug: string, itemId: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  return runAction(async () => {
    const result = await deleteItem(ctx, itemId);
    return result.mode === "removed" ? "Raw material deleted." : "Raw material deleted. Its past purchases, transfers and closings are kept for your records.";
  });
}

export async function createCategoryAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = categorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return runAction(async () => {
    await createCategory(ctx, parsed.data);
    return `Category "${parsed.data.name}" added.`;
  });
}

export async function renameCategoryAction(outletSlug: string, categoryId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = categorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return runAction(async () => {
    await renameCategory(ctx, categoryId, parsed.data);
    return "Category renamed.";
  });
}

export async function deleteCategoryAction(outletSlug: string, categoryId: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  return runAction(async () => {
    await deleteCategory(ctx, categoryId);
    return "Category deleted.";
  });
}

export async function createUnitAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = unitSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return runAction(async () => {
    await createUnit(ctx, parsed.data);
    return `Unit "${parsed.data.symbol}" added.`;
  });
}

export async function updateUnitAction(outletSlug: string, unitId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = unitSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return runAction(async () => {
    await updateUnit(ctx, unitId, parsed.data);
    return "Unit saved.";
  });
}

export async function deleteUnitAction(outletSlug: string, unitId: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  return runAction(async () => {
    await deleteUnit(ctx, unitId);
    return "Unit deleted.";
  });
}
