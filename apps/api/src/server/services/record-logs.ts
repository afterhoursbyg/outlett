import type { RecordKind, LogChange, RecordLog } from "@outlett/types/record-logs";
export type { RecordKind, LogChange, RecordLog } from "@outlett/types/record-logs";
import { BILLING_PERMISSIONS } from "@outlett/auth/billing-permissions";
import { sql } from "drizzle-orm";

import { withOutlet } from "@outlett/database/with-outlet";
import { authorizeReadAny, type RequestContext } from "@outlett/auth/context";
import { roleLabel, type Permission } from "@outlett/auth/permissions";

/**
 * Change history ("Logs") for one record, built from the audit log. Each entry
 * says what happened, who did it and when, and which fields changed from what
 * to what, with ids (category, unit, sub-outlet, raw materials) shown as names.
 */

/** Where each kind lives in the audit log, and who may read its history (the same people who can edit it). */
const kinds: Record<RecordKind, { entityType: string; permissions: Permission[]; actions?: string[] }> = {
  item: { entityType: "item", permissions: ["item:write"] },
  category: { entityType: "category", permissions: ["item:write"] },
  unit: { entityType: "unit", permissions: ["item:write"] },
  supplier: { entityType: "supplier", permissions: ["supplier:write", "supplier:read"] },
  // Daily closings are operations, not edits to the sub-outlet itself.
  sub_outlet: { entityType: "sub_outlet", permissions: ["suboutlet:manage"], actions: ["sub_outlet.%"] },
  // Salary changes have their own logs on the Salaries page.
  member: { entityType: "membership", permissions: ["staff:manage"], actions: ["staff.%", "membership.%"] },
  sale: { entityType: "sale", permissions: ["sale:read"] },
  menu_item: { entityType: "menu_item", permissions: ["item:write"] },
  menu_category: { entityType: "menu_category", permissions: ["item:write"] },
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
  recipe_saved: { title: "Recipe updated", tone: "edited" },
};

const fieldLabels: Record<string, string> = {
  name: "Name", symbol: "Symbol", code: "Code", shortCode: "Short code", price: "Price", kind: "Type", categoryId: "Category", baseUnitId: "Base unit",
  lowStockAlert: "Low stock alert", parLevel: "Par level", openingQty: "Opening stock", openingCost: "Opening cost / unit",
  active: "Status", billingPermissions: "Billing permissions", productStockEnabled: "Product stock", role: "Role", subOutletId: "Works in", email: "Email", username: "Username",
  phone: "Phone", paymentTerms: "Payment terms", accountHolder: "Account holder", bankName: "Bank", accountNumber: "Account number",
  ifsc: "IFSC", branch: "Branch", itemIds: "Raw materials", qrUploaded: "Payment QR", qrRemoved: "Payment QR removed",
  saleDate: "Sale date", cash: "Cash", upi: "UPI", card: "Card", other: "Other", total: "Total", note: "Note",
};
/** Never shown: technical keys, and anything secret. */
const hidden = new Set(["idempotencyKey", "password", "pin", "deleted", "fromItemId", "subOutlets", "ownerEmail", "ownerAccountCreated", "slug", "outletCode", "requestId"]);

type Names = Map<string, string>;

const text0 = (v: unknown) => String(v).slice(0, 10);

function show(key: string, value: unknown, names: Names): string {
  if (value === null || value === undefined || value === "") return "—";
  if (key === "active") return value ? "Active" : "Inactive";
  if (key === "productStockEnabled") return value ? "On" : "Off";
  if (key === "qrUploaded" || key === "qrRemoved") return value ? "Yes" : "No";
  if (key === "role") return roleLabel(String(value));
  if (key === "kind") return value === "PRODUCT" ? "Product" : "Raw material";
  if (key === "saleDate") return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${text0(value)}T00:00:00Z`));
  if (["cash", "upi", "card", "other", "total", "price"].includes(key)) return `₹${Number(value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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

export async function getRecordLogs(ctx: RequestContext, kind: RecordKind, id: string): Promise<RecordLog[]> {
  const spec = kinds[kind];
  authorizeReadAny(ctx, spec.permissions);
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ id: string; action: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null; reason: string | null; admin: boolean; at: string; actor: string; role: string | null }>(sql`
      select a.id, a.action, a.before, a.after, a.reason, a.admin_action as admin, a.created_at::text as at, u.name as actor, m.role::text as role
      from audit_log a
      join users u on u.id = a.actor_id
      left join memberships m on m.user_id = a.actor_id and m.outlet_id = a.outlet_id
      where a.outlet_id = ${ctx.outletId} and a.entity_type = ${spec.entityType} and a.entity_id = ${id}
        ${spec.actions ? sql`and (${sql.join(spec.actions.map((p) => sql`a.action like ${p}`), sql` or `)})` : sql``}
      -- Oldest first: the log reads top to bottom in the order things happened.
      order by a.created_at, a.id
      limit 200`);

    // Turn ids inside before/after (category, unit, sub-outlet, raw materials) into names in one lookup.
    const ids = new Set<string>();
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    for (const r of res.rows) for (const side of [r.before, r.after]) for (const [k, v] of Object.entries(side ?? {})) {
      if (!["categoryId", "baseUnitId", "subOutletId", "itemIds"].includes(k)) continue;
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
        union all select id::text, name from menu_categories where id in (${list})`);
      for (const f of found.rows) names.set(f.id, f.label);
    }

    return res.rows.map((r) => {
      const verb = r.action.slice(r.action.indexOf(".") + 1);
      const meta = actionTitles[verb] ?? { title: verb.replace(/_/g, " "), tone: "edited" as const };
      return {
        id: r.id,
        tone: meta.tone,
        title: meta.title,
        actor: r.admin ? `${r.actor} (Platform admin)` : r.role ? `${r.actor} (${roleLabel(r.role)})` : r.actor,
        at: r.at,
        reason: r.reason,
        // A rejected sale change keeps what was proposed under "requested": show it against the saved figures.
        changes: diff(verb === "edit_rejected" ? "edited" : meta.tone, r.before, (r.after?.requested as Record<string, unknown> | undefined) ?? r.after, names),
      };
    });
  });
}
