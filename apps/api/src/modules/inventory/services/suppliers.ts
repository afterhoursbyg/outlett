import { and, asc, eq, sql } from "drizzle-orm";

import { auditLog, items, supplierItems, suppliers } from "@outlett/database/schema";
import { withOutlet, type Tx } from "@outlett/database/with-outlet";
import { authorize, authorizeReadAny, ServiceError, type RequestContext } from "@outlett/auth/context";
import type { SupplierInput } from "@outlett/validators/inventory";

export const QR_MAX_BYTES = 1024 * 1024;
const QR_TYPES: Record<string, (b: Buffer) => boolean> = {
  "image/png": (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/webp": (b) => b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP",
};

/** Checks the bytes, not just the browser's claimed type, so only real images are stored. */
export function validateQrImage(file: { type: string; bytes: Buffer }) {
  if (file.bytes.length === 0) return null;
  if (file.bytes.length > QR_MAX_BYTES) throw new ServiceError("The QR image must be 1 MB or smaller.");
  const type = Object.keys(QR_TYPES).find((t) => QR_TYPES[t](file.bytes));
  if (!type) throw new ServiceError("Upload the QR as a PNG, JPEG or WebP image.");
  return { type, bytes: file.bytes };
}

export type SupplierRow = {
  id: string;
  name: string;
  phone: string | null;
  paymentTerms: string | null;
  accountHolder: string | null;
  bankName: string | null;
  accountNumber: string | null;
  ifsc: string | null;
  branch: string | null;
  hasQr: boolean;
  active: boolean;
  items: { id: string; name: string; code: string }[];
};

export async function listSuppliers(ctx: RequestContext, opts: { activeOnly?: boolean } = {}): Promise<SupplierRow[]> {
  authorizeReadAny(ctx, ["stock:read", "purchase:post", "supplier:write", "purchase:read", "supplier:read"]);
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{
      id: string; name: string; phone: string | null; payment_terms: string | null; account_holder: string | null; bank_name: string | null;
      account_number: string | null; ifsc: string | null; branch: string | null; has_qr: boolean; active: boolean;
      items: { id: string; name: string; code: string }[];
    }>(sql`
      select s.id, s.name, s.phone, s.payment_terms, s.account_holder, s.bank_name, s.account_number, s.ifsc, s.branch,
        s.payment_qr is not null as has_qr, s.active,
        coalesce((select json_agg(json_build_object('id', i.id, 'name', i.name, 'code', i.code) order by length(i.code), i.code)
          from supplier_items si join items i on i.id = si.item_id where si.supplier_id = s.id and i.deleted_at is null), '[]'::json) as items
      from suppliers s
      where s.outlet_id = ${ctx.outletId} ${opts.activeOnly ? sql`and s.active` : sql``}
      order by s.active desc, lower(s.name)`);
    return res.rows.map((r) => ({
      id: r.id, name: r.name, phone: r.phone, paymentTerms: r.payment_terms, accountHolder: r.account_holder, bankName: r.bank_name,
      accountNumber: r.account_number, ifsc: r.ifsc, branch: r.branch, hasQr: r.has_qr, active: r.active, items: r.items,
    }));
  });
}

async function setSupplierItems(tx: Tx, outletId: string, supplierId: string, itemIds: string[]) {
  const unique = [...new Set(itemIds)];
  if (unique.length) {
    const found = await tx.select({ id: items.id }).from(items).where(and(eq(items.outletId, outletId), sql`${items.deletedAt} is null`, sql`${items.id} in (${sql.join(unique.map((id) => sql`${id}`), sql`, `)})`));
    if (found.length !== unique.length) throw new ServiceError("One of the selected raw materials no longer exists.");
  }
  await tx.delete(supplierItems).where(eq(supplierItems.supplierId, supplierId));
  if (unique.length) await tx.insert(supplierItems).values(unique.map((itemId) => ({ outletId, supplierId, itemId })));
}

function columns(input: SupplierInput) {
  return {
    name: input.name, phone: input.phone ?? null, paymentTerms: input.paymentTerms ?? null,
    accountHolder: input.accountHolder ?? null, bankName: input.bankName ?? null, accountNumber: input.accountNumber ?? null,
    ifsc: input.ifsc ?? null, branch: input.branch ?? null,
  };
}

/** Audit rows never carry the full account number. */
const masked = (input: SupplierInput) => ({ ...input, accountNumber: input.accountNumber ? `••••${input.accountNumber.slice(-4)}` : undefined });

export async function createSupplier(ctx: RequestContext, input: SupplierInput, qr?: { type: string; bytes: Buffer } | null) {
  authorize(ctx, "supplier:write");
  return withOutlet(ctx, async (tx) => {
    const [row] = await tx.insert(suppliers).values({ outletId: ctx.outletId, ...columns(input), paymentQr: qr?.bytes, paymentQrType: qr?.type, createdBy: ctx.userId }).returning({ id: suppliers.id });
    await setSupplierItems(tx, ctx.outletId, row.id, input.itemIds);
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "supplier.created", entityType: "supplier", entityId: row.id, after: { ...masked(input), qrUploaded: !!qr }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
    return { supplierId: row.id };
  });
}

export async function updateSupplier(ctx: RequestContext, supplierId: string, input: SupplierInput, qr: { type: string; bytes: Buffer } | null, removeQr: boolean) {
  authorize(ctx, "supplier:write");
  return withOutlet(ctx, async (tx) => {
    // Full snapshot (account number masked) so the change log can show exactly what changed.
    const vendor = and(eq(suppliers.id, supplierId), eq(suppliers.outletId, ctx.outletId));
    const [row] = await tx.select({ name: suppliers.name, phone: suppliers.phone, paymentTerms: suppliers.paymentTerms, accountHolder: suppliers.accountHolder, bankName: suppliers.bankName, accountNumber: suppliers.accountNumber, ifsc: suppliers.ifsc, branch: suppliers.branch }).from(suppliers).where(vendor).for("update");
    if (!row) throw new ServiceError("Vendor not found.");
    const linked = await tx.select({ itemId: supplierItems.itemId }).from(supplierItems).where(eq(supplierItems.supplierId, supplierId));
    const before = { ...row, accountNumber: row.accountNumber ? `••••${row.accountNumber.slice(-4)}` : undefined, itemIds: linked.map((l) => l.itemId) };
    await tx.update(suppliers).set({
      ...columns(input),
      ...(qr ? { paymentQr: qr.bytes, paymentQrType: qr.type } : removeQr ? { paymentQr: null, paymentQrType: null } : {}),
    }).where(vendor);
    await setSupplierItems(tx, ctx.outletId, supplierId, input.itemIds);
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "supplier.updated", entityType: "supplier", entityId: supplierId, before, after: { ...masked(input), qrUploaded: !!qr, qrRemoved: removeQr && !qr }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
  });
}

/** Suppliers are archived, never deleted. */
export async function setSupplierActive(ctx: RequestContext, supplierId: string, active: boolean) {
  authorize(ctx, "supplier:write");
  return withOutlet(ctx, async (tx) => {
    const updated = await tx.update(suppliers).set({ active }).where(and(eq(suppliers.id, supplierId), eq(suppliers.outletId, ctx.outletId))).returning({ id: suppliers.id });
    if (!updated[0]) throw new ServiceError("Vendor not found.");
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: active ? "supplier.activated" : "supplier.deactivated", entityType: "supplier", entityId: supplierId, after: { active }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
  });
}

export async function getSupplierQr(ctx: RequestContext, supplierId: string) {
  // Vendor payment details are for people who buy or pay, not for stock-only roles.
  authorizeReadAny(ctx, ["purchase:post", "supplier:write", "purchase:read", "supplier:read"]);
  return withOutlet(ctx, async (tx) => {
    const [row] = await tx.select({ bytes: suppliers.paymentQr, type: suppliers.paymentQrType }).from(suppliers).where(and(eq(suppliers.id, supplierId), eq(suppliers.outletId, ctx.outletId))).limit(1);
    return row?.bytes && row.type ? { bytes: row.bytes, type: row.type } : null;
  });
}

export async function listSupplierNames(ctx: RequestContext) {
  authorizeReadAny(ctx, ["stock:read", "purchase:post", "supplier:write", "purchase:read", "supplier:read"]);
  return withOutlet(ctx, (tx) => tx.select({ id: suppliers.id, name: suppliers.name }).from(suppliers).where(and(eq(suppliers.outletId, ctx.outletId), eq(suppliers.active, true))).orderBy(asc(suppliers.name)));
}
