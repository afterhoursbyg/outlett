import { requireOutletContext, rememberSubOutlet } from "../../auth/session";
import { createSubOutlet, deleteSubOutlet, renameSubOutlet, setDeliveryEnabled, setPickupEnabled, setLiveViewEnabled, setDineInEnabled, setProductStockEnabled, setSubOutletActive } from "../services/sub-outlets";
import { subOutletSchema } from "@outlett/validators/inventory";
import { notifyBillingChange } from "../../billing/changes";
import { runAction, zodMessage, type ActionState } from "../../../server/action-state";

/** Switches the sub-outlet this browser works in (remembered per outlet). */
export async function selectSubOutletAction(outletSlug: string, subOutletId: string) {
  const { access, subOutlets } = await requireOutletContext(outletSlug);
  if (!subOutlets.some((s) => s.id === subOutletId)) return { ok: false, message: "That sub-outlet is not available.", at: Date.now() };
  rememberSubOutlet(access.outletId, subOutletId);

  return { ok: true, message: "", at: Date.now() };
}

export async function createSubOutletAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = subOutletSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return runAction(async () => {
    await createSubOutlet(ctx, parsed.data);
    return `${parsed.data.name} added.`;
  });
}

export async function renameSubOutletAction(outletSlug: string, subOutletId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = subOutletSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return runAction(async () => {
    await renameSubOutlet(ctx, subOutletId, parsed.data);
    return "Renamed.";
  });
}

export async function toggleSubOutletAction(outletSlug: string, subOutletId: string, active: boolean) {
  const { ctx } = await requireOutletContext(outletSlug);
  return runAction(async () => {
    await setSubOutletActive(ctx, subOutletId, active);
    return active ? "Sub-outlet activated." : "Sub-outlet deactivated.";
  });
}

export async function deleteSubOutletAction(outletSlug: string, subOutletId: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  return runAction(async () => {
    await deleteSubOutlet(ctx, subOutletId);
    return "Sub-outlet deleted.";
  });
}

export async function setDineInAction(outletSlug: string, subOutletId: string, enabled: boolean) {
  const { ctx } = await requireOutletContext(outletSlug);
  return runAction(async () => {
    await setDineInEnabled(ctx, subOutletId, enabled);
    notifyBillingChange(ctx.outletId, "session");
    return enabled ? "Dine-in turned on." : "Dine-in turned off.";
  });
}

export async function setPickupAction(outletSlug: string, subOutletId: string, enabled: boolean) {
  const { ctx } = await requireOutletContext(outletSlug);
  return runAction(async () => {
    await setPickupEnabled(ctx, subOutletId, enabled);
    notifyBillingChange(ctx.outletId, "session");
    return enabled ? "Pickup turned on." : "Pickup turned off.";
  });
}

export async function setDeliveryAction(outletSlug: string, subOutletId: string, enabled: boolean) {
  const { ctx } = await requireOutletContext(outletSlug);
  return runAction(async () => {
    await setDeliveryEnabled(ctx, subOutletId, enabled);
    notifyBillingChange(ctx.outletId, "session");
    return enabled ? "Delivery turned on." : "Delivery turned off.";
  });
}

export async function setLiveViewAction(outletSlug: string, subOutletId: string, enabled: boolean) {
  const { ctx } = await requireOutletContext(outletSlug);
  return runAction(async () => {
    await setLiveViewEnabled(ctx, subOutletId, enabled);
    notifyBillingChange(ctx.outletId, "session");
    return enabled ? "Live view turned on." : "Live view turned off.";
  });
}

export async function setProductStockAction(outletSlug: string, subOutletId: string, enabled: boolean) {
  const { ctx } = await requireOutletContext(outletSlug);
  return runAction(async () => {
    await setProductStockEnabled(ctx, subOutletId, enabled);
    return enabled ? "Product stock turned on." : "Product stock turned off.";
  });
}
