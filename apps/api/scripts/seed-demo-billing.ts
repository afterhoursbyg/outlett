import { and, eq, sql } from "drizzle-orm";
import { BILLING_PERMISSIONS, effectiveBillingPermissions, type BillingPermission, type BillingRole } from "@outlett/auth/billing-permissions";
import type { RequestContext } from "@outlett/auth/context";
import { hashSecret } from "@outlett/auth/pin";
import { billingAppAssignments, diningTables, memberships, menuCategories, menuItems, subOutlets, users } from "@outlett/database/schema";
import { withOutlet } from "@outlett/database/with-outlet";
import { assertOutletUsernameAvailable, insertCredentialUser, lockOutletUsernames } from "../src/modules/auth/services/users";
import { sendKot, settleOrder } from "../src/modules/billing/services/billing";

const locations = [
  {
    name: "Main Sub Outlet",
    staff: ["biller", "captain"],
    menu: [
      { category: "Meals", items: [["Masala Dosa", "120"], ["Paneer Wrap", "160"], ["Idli Sambar", "80"]] },
      { category: "Drinks", items: [["Filter Coffee", "50"], ["Masala Chai", "40"], ["Fresh Lime Soda", "75"]] },
    ],
  },
  {
    name: "Maya Sweets",
    staff: ["sweets_biller", "sweets_captain"],
    menu: [
      { category: "Sweets", items: [["Gulab Jamun", "75"], ["Kaju Katli", "140"], ["Rasmalai", "95"]] },
      { category: "Snacks", items: [["Samosa", "40"], ["Dhokla", "65"], ["Sweet Lassi", "85"]] },
    ],
  },
] as const;

export async function seedDemoBilling(outlet: { id: string; code: string; createdBy: string }, pin: string) {
  const scope = { outletId: outlet.id, allowedOutletIds: [outlet.id] };
  const samples = await withOutlet(scope, async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`demo-billing:${outlet.id}`}))`);
    await lockOutletUsernames(tx, outlet.id);
    const samples = [];
    for (const location of locations) {
      const [subOutlet] = await tx.select({ id: subOutlets.id }).from(subOutlets)
        .where(and(eq(subOutlets.outletId, outlet.id), eq(subOutlets.name, location.name), eq(subOutlets.active, true), eq(subOutlets.outletStock, false)));
      if (!subOutlet) continue;

      const base = { outletId: outlet.id, subOutletId: subOutlet.id, createdBy: outlet.createdBy };
      const [biller, captain] = location.staff;
      const assignments: { username: string; role: BillingRole; permissions: BillingPermission[] }[] = [
        { username: biller, role: "BILLER", permissions: BILLING_PERMISSIONS.map(({ key }) => key) },
        { username: captain, role: "WAITER", permissions: ["order:take", "bill:generate"] },
      ];
      const staff = new Map<string, string>();
      for (const { username, role, permissions } of assignments) {
        const email = `${username}@billing-demo.outlett.local`;
        const [existing] = await tx.select({ id: users.id }).from(memberships)
          .innerJoin(users, eq(users.id, memberships.userId))
          .where(and(eq(memberships.outletId, outlet.id), eq(users.email, email)));
        if (existing) {
          staff.set(username, existing.id);
          continue;
        }
        await assertOutletUsernameAvailable(tx, outlet.id, username);
        const userId = await insertCredentialUser(tx, {
          name: username, email, username, outletCode: outlet.code, passwordHash: await hashSecret(pin),
        });
        await tx.update(users).set({ mustChangePassword: false }).where(eq(users.id, userId));
        await tx.insert(memberships).values({ ...base, userId, role });
        await tx.insert(billingAppAssignments).values({ outletId: outlet.id, userId, role, subOutletId: subOutlet.id, permissions });
        staff.set(username, userId);
      }

      await tx.insert(menuCategories).values(location.menu.map(({ category }, position) => ({
        ...base, name: category, position,
      }))).onConflictDoNothing();
      const categories = await tx.select({ id: menuCategories.id, name: menuCategories.name }).from(menuCategories)
        .where(eq(menuCategories.subOutletId, subOutlet.id));
      const items = await tx.insert(menuItems).values(location.menu.flatMap(({ category, items }) => {
        const categoryId = categories.find(({ name }) => name.toLowerCase() === category.toLowerCase())?.id;
        if (!categoryId) throw new Error(`Demo menu category "${category}" is missing.`);
        return items.map(([name, price], position) => ({ ...base, categoryId, name, price, position }));
      })).onConflictDoNothing().returning({ id: menuItems.id, price: menuItems.price });
      const tables = await tx.insert(diningTables).values([
        { ...base, area: "Main", name: "T1" },
        { ...base, area: "Main", name: "T2" },
        { ...base, area: "Main", name: "T3" },
        { ...base, area: "Patio", name: "P1" },
      ]).onConflictDoNothing().returning({ id: diningTables.id, name: diningTables.name });

      const item = items[0];
      const table = tables.find(({ name }) => name === "T1");
      const userId = staff.get(biller);
      if (item?.price && table && userId) {
        const ctx: RequestContext = {
          ...scope, subOutletId: subOutlet.id, userId, role: "BILLER",
          isPlatformAdmin: false, billingPermissions: effectiveBillingPermissions("BILLER", BILLING_PERMISSIONS.map(({ key }) => key)),
        };
        samples.push({ ctx, item: { id: item.id, price: item.price }, tableId: table.id });
      }
    }
    return samples;
  });

  for (const { ctx, item, tableId } of samples) {
    const items = [{ menuItemId: item.id, qty: 1 }];
    await sendKot(ctx, { type: "DINE_IN", tableId, persons: 2, items, orderNote: "Demo dine-in order" });
    const { orderId } = await sendKot(ctx, { type: "TAKEAWAY", items, orderNote: "Demo settled takeaway" });
    await settleOrder(ctx, orderId, { cash: "0", upi: item.price, card: "0", other: "0" });
  }
  console.log(`Billing demo for outlet ${outlet.code}. Use the demo PIN with biller / captain at Main Sub Outlet, or sweets_biller / sweets_captain at Maya Sweets.`);
}
