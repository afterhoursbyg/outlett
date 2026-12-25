import type { RecordKind, LogChange, RecordLog } from "@outlett/types/record-logs";
export type { RecordKind, LogChange, RecordLog } from "@outlett/types/record-logs";
import { humanize } from "@core/lib/format";
import { getStockLogs } from "./stock-logs";
import { BILLING_PERMISSIONS } from "@outlett/auth/billing-permissions";
import { sql } from "drizzle-orm";

import { withOutlet } from "@outlett/database/with-outlet";
import { authorizeReadAny, type RequestContext } from "@outlett/auth/context";
import { can, inventoryItemWritePermission, isSubOutletRole, roleLabel, type Permission } from "@outlett/auth/permissions";

/**
 * Change history ("Logs") for one record, built from the audit log. Each entry
 * says what happened, who did it and when, and which fields changed from what
 * to what, with ids (category, unit, sub-outlet, raw materials) shown as names.
 */

/** Where each kind lives in the audit log, and who may read its history (the same people who can edit it). */
const kinds: Record<Exclude<RecordKind, "stock">, { entityType?: string; permissions: Permission[]; actions?: string[] }> = {
  item: { entityType: "item", permissions: ["inventory:catalog:write"] },
  category: { entityType: "category", permissions: ["inventory:catalog:write"] },
  unit: { entityType: "unit", permissions: ["inventory:catalog:write"] },
  supplier: { entityType: "supplier", permissions: ["supplier:write", "supplier:read"] },
  // Daily closings are operations, not edits to the sub-outlet itself.
  sub_outlet: { entityType: "sub_outlet", permissions: ["suboutlet:manage"], actions: ["sub_outlet.%", "menu.dine_in_qr_updated"] },
  // Salary changes have their own logs on the Salaries page.
  member: { entityType: "membership", permissions: ["staff:manage"], actions: ["staff.%", "membership.%"] },
  sale: { entityType: "sale", permissions: ["sale:read"] },
  menu_item: { entityType: "menu_item", permissions: ["item:write"] },
  menu_variant: { entityType: "menu_variant", permissions: ["item:write"] },
  menu_category: { entityType: "menu_category", permissions: ["item:write"] },
  transfer: { entityType: "transfer", permissions: ["stock:read"] },
  wastage: { entityType: "wastage_entry", permissions: ["stock:read"] },
  closing: { entityType: "sub_outlet", permissions: ["closing:submit", "reports:read"], actions: ["closing.%"] },
  table: { entityType: "dining_table", permissions: ["item:write"] },
  table_changes: { entityType: "dining_table", permissions: ["item:write"] },
  outlet: { entityType: "outlet", permissions: ["outlet:manage"] },
  outlet_activity: { permissions: ["audit:read"] },
  menu_settings: { entityType: "sub_outlet", permissions: ["item:write"], actions: ["menu.%"] },
};

const actionTitles: Record<string, { title: string; tone: RecordLog["tone"] }> = {
  created: { title: "Created", tone: "created" },
  provisioned: { title: "Added to the team", tone: "created" },
  upserted: { title: "Added to the team", tone: "created" },
  updated: { title: "Edited", tone: "edited" },
  renamed: { title: "Renamed", tone: "edited" },
  activated: { title: "Activated", tone: "status" },
  deactivated: { title: "Deactivated", tone: "status" },
  archived: { title: "Deleted (history kept)", tone: "deleted" },
  deleted: { title: "Deleted", tone: "deleted" },
  product_stock: { title: "Product stock changed", tone: "status" },
  pin_reset: { title: "PIN reset", tone: "status" },
  unlocked: { title: "Account unlocked", tone: "status" },
  recorded: { title: "Recorded", tone: "created" },
  edit_requested: { title: "Change requested", tone: "status" },
  edit_approved: { title: "Change approved", tone: "edited" },
  edit_rejected: { title: "Change rejected", tone: "deleted" },
  status_changed: { title: "Status changed", tone: "status" },
  items_reordered: { title: "Menu items reordered", tone: "edited" },
  categories_reordered: { title: "Menu categories reordered", tone: "edited" },
  dine_in_qr_updated: { title: "Dine-in QR changed", tone: "status" },
  issued: { title: "Stock issued", tone: "created" },
  dispatched: { title: "Transfer dispatched", tone: "created" },
  accepted: { title: "Transfer accepted", tone: "status" },
  rejected: { title: "Rejected", tone: "status" },
  partly_rejected: { title: "Transfer partially accepted", tone: "status" },
  return_confirmed: { title: "Return confirmed", tone: "status" },
  return_declined: { title: "Return declined", tone: "status" },
  posted: { title: "Wastage posted", tone: "created" },
  requested: { title: "Wastage reported", tone: "created" },
  submitted: { title: "Wastage submitted", tone: "created" },
  approved: { title: "Wastage approved", tone: "status" },
  closed: { title: "Stock day closed", tone: "status" },
  reopened: { title: "Stock day reopened", tone: "status" },
  recipe_saved: { title: "Recipe updated", tone: "edited" },
};

const fieldLabels: Record<string, string> = {
  lines: "Items and quantities", taxIds: "Taxes", taxPercent: "Tax (%)", entries: "Positions changed", area: "Area", status: "Status", lockedThrough: "Closed through", date: "Business day", items: "Items counted",
  transferNo: "Transfer number", from: "From", to: "To", receiver: "Receiver", returned: "Quantity returned",
  reason: "Reason", returnStatus: "Return status", qty: "Quantity", occurredOn: "Business date", enabled: "Enabled",
  name: "Name", symbol: "Symbol", code: "Code", shortCode: "Short code", price: "Price", kind: "Type", categoryId: "Category", baseUnitId: "Base unit",
  lowStockAlert: "Low stock alert", parLevel: "Par level", openingQty: "Opening stock", openingCost: "Opening cost / unit",
  unavailableAreas: "Unavailable areas", active: "Status", billingApp: "App", billingPermissions: "Billing permissions", dineInEnabled: "Dine-in", pickupEnabled: "Pickup", deliveryEnabled: "Delivery", liveViewEnabled: "Live view", productStockEnabled: "Product stock", role: "Role", subOutletId: "Works in", email: "Email", username: "Username",
  phone: "Phone", paymentTerms: "Payment terms", accountHolder: "Account holder", bankName: "Bank", accountNumber: "Account number",
  ifsc: "IFSC", branch: "Branch", itemIds: "Raw materials", qrUploaded: "Payment QR", qrRemoved: "Payment QR removed",
  saleDate: "Sale date", cash: "Cash", upi: "UPI", card: "Card", other: "Other", total: "Total", note: "Note",
};
/** Never shown: technical keys, and anything secret. */
const hidden = new Set(["idempotencyKey", "password", "pin", "deleted", "fromItemId", "subOutlets", "ownerEmail", "ownerAccountCreated", "slug", "outletCode", "requestId"]);

type Names = Map<string, string>;

function quantityLines(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((line: unknown) => {
    if (typeof line !== "object" || line === null || !("itemId" in line) || !("qty" in line)) return [];
    return typeof line.itemId === "string" && (typeof line.qty === "string" || typeof line.qty === "number")
      ? [{ itemId: line.itemId, qty: line.qty }]
      : [];
  });
}

const text0 = (v: unknown) => String(v).slice(0, 10);

function show(key: string, value: unknown, names: Names): string {
  if (value === null || value === undefined || value === "") return "—";
  if (key === "enabled") return value ? "On" : "Off";
  if (key === "active") return value ? "Active" : "Inactive";
  if (key === "productStockEnabled" || key === "dineInEnabled" || key === "pickupEnabled" || key === "deliveryEnabled" || key === "liveViewEnabled") return value ? "On" : "Off";
  if (key === "qrUploaded" || key === "qrRemoved") return value ? "Yes" : "No";
  if (key === "role") return roleLabel(String(value));
  if (key === "kind") return value === "PRODUCT" ? "Product" : "Raw material";
  if (key === "saleDate") return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${text0(value)}T00:00:00Z`));
  if (["cash", "upi", "card", "other", "total", "price"].includes(key)) return `₹${Number(value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (key === "lines") return quantityLines(value).map(({ itemId, qty }) => `${names.get(itemId) ?? "Item"} × ${Number(qty)}`).join(", ") || "—";
  if (key === "billingPermissions" && Array.isArray(value)) return value.length ? value.map((v) => BILLING_PERMISSIONS.find((p) => p.key === v)?.label ?? String(v)).join(", ") : "None";
  if (Array.isArray(value)) return value.length ? value.map((v) => names.get(String(v)) ?? String(v)).join(", ") : "—";
  const text = String(value);
  if (names.has(text)) return names.get(text)!;
  // Quantities and amounts are stored as decimal strings: drop trailing zeros.
  if (/^-?\d+\.\d+$/.test(text)) return String(Number(text));
  return text;
}

/** Field order follows fieldLabels, so every entry reads the same way. */
const order = Object.keys(fieldLabels);
const byOrder = (a: string, b: string) => order.indexOf(a) - order.indexOf(b);

/** Field-by-field differences. Created/deleted entries list what the record held. */
function diff(tone: RecordLog["tone"], before: Record<string, unknown> | null, after: Record<string, unknown> | null, names: Names): LogChange[] {
  const keys = (o: Record<string, unknown> | null) => Object.keys(o ?? {}).filter((k) => !hidden.has(k) && fieldLabels[k]).sort(byOrder);
  const label = (k: string) => fieldLabels[k];
  // Flags like "Payment QR: No", and zero amounts on a new sale, only add noise.
  const empty = (k: string, v: unknown) => show(k, v, names) === "—" || ((k === "qrUploaded" || k === "qrRemoved") && !v) || (["cash", "upi", "card", "other"].includes(k) && Number(v) === 0);
  if (tone === "created") return keys(after).filter((k) => !empty(k, after![k])).map((k) => ({ label: label(k), to: show(k, after![k], names) }));
  if (tone === "deleted") return keys(before).filter((k) => !empty(k, before![k])).map((k) => ({ label: label(k), from: show(k, before![k], names) }));
  const same = (a: unknown, b: unknown, k: string) => {
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x) => b.includes(x));
    return show(k, a, names) === show(k, b, names);
  };
  const changes: LogChange[] = [];
  for (const k of [...new Set([...keys(before), ...keys(after)])].sort(byOrder)) {
    const inBefore = !!before && k in before, inAfter = !!after && k in after;
    if (inBefore && inAfter) {
      if (!same(before![k], after![k], k)) changes.push({ label: label(k), from: show(k, before![k], names), to: show(k, after![k], names) });
    } else if (inAfter && !empty(k, after![k])) {
      // Older entries saved only part of the "before" value: show the new value on its own.
      changes.push({ label: label(k), to: show(k, after![k], names) });
    }
    // Only in "before": that field was not part of this change.
  }
  return changes;
}

function recordScope(ctx: RequestContext, kind: RecordKind, id: string) {
  switch (kind) {
    case "item":
      return can(ctx.role, inventoryItemWritePermission("PRODUCT")) ? sql`` : sql`and exists (
        select 1 from items i where i.id = a.entity_id and i.outlet_id = a.outlet_id and i.kind = 'RAW_MATERIAL'
      )`;
    case "transfer":
      return sql`and exists (
        select 1 from transfers t join sub_outlets source on source.id = t.from_sub_outlet_id
        where t.id = a.entity_id and t.outlet_id = a.outlet_id
          and (source.outlet_stock or t.from_sub_outlet_id = ${ctx.subOutletId} or t.to_sub_outlet_id = ${ctx.subOutletId})
      )`;
    case "wastage":
      return sql`and exists (
        select 1 from wastage_entries w where w.id = a.entity_id and w.outlet_id = a.outlet_id
          and w.sub_outlet_id = ${ctx.subOutletId}
          ${isSubOutletRole(ctx.role) ? sql`and w.created_by = ${ctx.userId}` : sql``}
      )`;
    case "outlet_activity":
      return sql`and a.outlet_id = ${id}`;
    case "closing":
    case "menu_settings":
      return sql`and a.entity_id = ${ctx.subOutletId}`;
    case "table":
    case "table_changes":
      return sql`and coalesce(a.after->>'subOutletId', a.before->>'subOutletId') = ${ctx.subOutletId}
        ${kind === "table_changes" ? sql`and ${id}::uuid = ${ctx.subOutletId}::uuid` : sql``}`;
    default:
      return sql``;
  }
}

export async function getRecordLogs(ctx: RequestContext, kind: RecordKind, id: string): Promise<RecordLog[]> {
  if (kind === "stock") return getStockLogs(ctx, id);
  const spec = kinds[kind];
  authorizeReadAny(ctx, spec.permissions);
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ id: string; entity_type: string; action: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null; reason: string | null; admin: boolean; at: string; actor: string; role: string | null }>(sql`
      select a.id, a.entity_type, a.action, a.before, a.after, a.reason, a.admin_action as admin, a.created_at::text as at, u.name as actor, m.role::text as role
      from audit_log a
      join users u on u.id = a.actor_id
      left join memberships m on m.user_id = a.actor_id and m.outlet_id = a.outlet_id
      where a.outlet_id = ${ctx.outletId}
        ${spec.entityType ? sql`and a.entity_type = ${spec.entityType}` : sql``}
        ${kind === "table_changes" || kind === "outlet_activity" ? sql`` : sql`and a.entity_id = ${id}`}
        ${recordScope(ctx, kind, id)}
        ${spec.actions ? sql`and (${sql.join(spec.actions.map((p) => sql`a.action like ${p}`), sql` or `)})` : sql``}
      order by a.created_at desc, a.id desc
      limit 200`);

    // Turn ids inside before/after (category, unit, sub-outlet, raw materials) into names in one lookup.
    const ids = new Set<string>();
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    for (const r of kind === "outlet_activity" ? [] : res.rows) for (const side of [r.before, r.after]) for (const [k, v] of Object.entries(side ?? {})) {
      if (k === "lines") {
        for (const { itemId } of quantityLines(v)) if (uuid.test(itemId)) ids.add(itemId);
      }
      if (!["categoryId", "baseUnitId", "subOutletId", "itemIds", "taxIds"].includes(k)) continue;
      for (const x of Array.isArray(v) ? v : [v]) if (typeof x === "string" && uuid.test(x)) ids.add(x);
    }
    const names: Names = new Map();
    if (ids.size) {
      const list = sql.join([...ids].map((x) => sql`${x}::uuid`), sql`, `);
      const found = await tx.execute<{ id: string; label: string }>(sql`
        select id::text, name as label from categories where id in (${list})
        union all select id::text, symbol from units where id in (${list})
        union all select id::text, name from sub_outlets where id in (${list})
        union all select id::text, name from items where id in (${list})
        union all select id::text, name from menu_categories where id in (${list})
        union all select id::text, name from menu_taxes where id in (${list})`);
      for (const f of found.rows) names.set(f.id, f.label);
    }

    return res.rows.map((r) => {
      const verb = r.action.slice(r.action.indexOf(".") + 1);
      const meta = actionTitles[verb] ?? { title: verb.replace(/_/g, " "), tone: "edited" as const };
      const name = r.after?.name ?? r.before?.name;
      const entity = humanize(r.entity_type);
      const title = kind === "outlet_activity" ? [entity, meta.title, typeof name === "string" ? name : null].filter(Boolean).join(" · ")
        : kind === "table_changes" ? `${meta.title} · ${String(name ?? "Table")}` : meta.title;
      return {
        id: r.id,
        tone: meta.tone,
        title,
        actor: r.admin ? `${r.actor} (Platform admin)` : r.role ? `${r.actor} (${roleLabel(r.role)})` : r.actor,
        at: r.at,
        reason: kind === "outlet_activity" ? null : r.reason,
        // A rejected sale change keeps what was proposed under "requested": show it against the saved figures.
        changes: kind === "outlet_activity" ? [] : diff(verb === "edit_rejected" ? "edited" : meta.tone, r.before, (r.after?.requested as Record<string, unknown> | undefined) ?? r.after, names),
      };
    });
  });
}
