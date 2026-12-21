import { requireOutletContext } from "../../auth/session";
import { createSupplier, setSupplierActive, updateSupplier, validateQrImage } from "../services/suppliers";
import { supplierSchema } from "@outlett/validators/inventory";
import { runAction, zodMessage, type ActionState } from "../../../server/action-state";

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
  return runAction(async () => {
    await createSupplier(ctx, parsed.data, await qrFromForm(formData));
    return `${parsed.data.name} added.`;
  });
}

export async function updateSupplierAction(outletSlug: string, supplierId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = supplierSchema.safeParse(supplierFields(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return runAction(async () => {
    await updateSupplier(ctx, supplierId, parsed.data, await qrFromForm(formData), formData.get("removeQr") === "on");
    return `${parsed.data.name} saved.`;
  });
}

export async function toggleSupplierAction(outletSlug: string, supplierId: string, active: boolean) {
  const { ctx } = await requireOutletContext(outletSlug);
  return runAction(async () => {
    await setSupplierActive(ctx, supplierId, active);
    return active ? "Vendor restored." : "Vendor archived.";
  });
}
