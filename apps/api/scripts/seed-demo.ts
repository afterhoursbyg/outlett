/**
 * Seeds a demo outlet "Maya Foods" (random six-digit Outlet ID) with two sub-outlets,
 * Main Sub Outlet and Maya Sweets, and about a month of activity. Everything
 * that moves stock goes through the real services, so the seed also exercises
 * the ledger, transfers and closing rules.
 *
 *   pnpm db:seed           # adds Maya Foods and backfills missing billing fixtures
 */
import { config } from "dotenv";

// Env files live at the repo root; these commands run from apps/api.
config({ path: ["../../.env.local", "../../.env"] });

// Staff sign in with a 6-digit PIN; the owner keeps a password.
const DEMO_PIN = process.env.DEMO_PIN || "246810";
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || "Outlett-Demo-2026!";

// Deterministic pseudo-random so every seed looks the same.
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

function daysAgo(n: number) {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

async function main() {
  const { eq, sql } = await import("drizzle-orm");
  const { db, pool } = await import("@outlett/database");
  const schema = await import("@outlett/database/schema");
  const { provisionAuthUser } = await import("../src/modules/auth/services/users");
  const { createItem } = await import("../src/modules/inventory/services/items");
  const { nextOutletCode } = await import("../src/modules/outlets/services/outlet-code");
  const { createCategory, listCategories, listUnits, seedDefaultUnits } = await import("../src/modules/inventory/services/catalog");
  const { createSupplier } = await import("../src/modules/inventory/services/suppliers");
  const { createAndPostPurchase } = await import("../src/modules/inventory/services/purchases");
  const { logWastage } = await import("../src/modules/inventory/services/wastage");
  const { postStockMovement } = await import("../src/modules/inventory/services/stock");
  const { acceptTransfer, sendToSubOutlet } = await import("../src/modules/inventory/services/transfers");
  const { seedDemoBilling } = await import("./seed-demo-billing");
  const { closeDay } = await import("../src/modules/inventory/services/closing");
  type Ctx = import("@outlett/auth/context").RequestContext;

  const asAdmin = <T,>(fn: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<T>) =>
    db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
      return fn(tx);
    });

  const [admin] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.platformAdmin, true)).limit(1);
  if (!admin) throw new Error("Run pnpm admin:bootstrap first so the demo outlet has a creator.");

  const existing = await asAdmin((tx) => tx.select({ id: schema.outlets.id, code: schema.outlets.outletCode, createdBy: schema.outlets.createdBy }).from(schema.outlets).where(eq(schema.outlets.slug, "maya-foods")).limit(1));
  if (existing[0]) {
    await seedDemoBilling({ ...existing[0], createdBy: existing[0].createdBy ?? admin.id }, DEMO_PIN);
    await pool.end();
    return;
  }
  // Use the same six-digit Outlet ID allocator as the admin form.
  const DEMO_OUTLET_ID = await asAdmin((tx) => nextOutletCode(tx));

  console.log("Creating users…");
  const owner = await provisionAuthUser({ name: "Priya Sharma", email: "priya@outlett.local", password: DEMO_PASSWORD });
  const invManager = await provisionAuthUser({ name: "Meena Iyer", email: "meena@outlett.local", password: DEMO_PIN, outletCode: DEMO_OUTLET_ID, username: "meena" });
  const trfManager = await provisionAuthUser({ name: "Sunil Rao", email: "sunil@outlett.local", password: DEMO_PIN, outletCode: DEMO_OUTLET_ID, username: "sunil" });
  // Receivers at each sub-outlet: Outlet Store issues go to them by name and wait for them to accept.
  const ravi = await provisionAuthUser({ name: "Ravi Kumar", email: "ravi@outlett.local", password: DEMO_PIN, outletCode: DEMO_OUTLET_ID, username: "ravi" });
  const anu = await provisionAuthUser({ name: "Anu Das", email: "anu@outlett.local", password: DEMO_PIN, outletCode: DEMO_OUTLET_ID, username: "anu" });
  await db.update(schema.users).set({ mustChangePassword: false }).where(sql`${schema.users.id} in (${owner.userId}, ${invManager.userId}, ${trfManager.userId}, ${ravi.userId}, ${anu.userId})`);

  console.log("Creating Maya Foods with two sub-outlets…");
  const { outletId, foodCourt, sweets, outletStock } = await asAdmin(async (tx) => {
    const [outlet] = await tx.insert(schema.outlets).values({ name: "Maya Foods", slug: "maya-foods", outletCode: DEMO_OUTLET_ID, createdBy: admin.id }).returning({ id: schema.outlets.id });
    await tx.insert(schema.outletSettings).values({ outletId: outlet.id, wastageApprovalThreshold: "1500", updatedBy: admin.id });
    const [foodCourt] = await tx.insert(schema.subOutlets).values({ outletId: outlet.id, name: "Main Sub Outlet", productStockEnabled: true, createdBy: admin.id }).returning({ id: schema.subOutlets.id });
    const [sweets] = await tx.insert(schema.subOutlets).values({ outletId: outlet.id, name: "Maya Sweets", productStockEnabled: true, createdBy: admin.id }).returning({ id: schema.subOutlets.id });
    const [outletStock] = await tx.insert(schema.subOutlets).values({
      outletId: outlet.id, name: "Outlet Store", outletStock: true, createdBy: admin.id,
    }).returning({ id: schema.subOutlets.id });
    await seedDefaultUnits(tx, outlet.id, admin.id);
    await tx.insert(schema.memberships).values([
      { userId: owner.userId, outletId: outlet.id, role: "OWNER", createdBy: admin.id },
      { userId: invManager.userId, outletId: outlet.id, role: "INVENTORY_MANAGER", createdBy: admin.id },
      { userId: trfManager.userId, outletId: outlet.id, role: "ACCOUNTANT", createdBy: admin.id },
      { userId: ravi.userId, outletId: outlet.id, role: "STAFF", subOutletId: foodCourt.id, createdBy: admin.id },
      { userId: anu.userId, outletId: outlet.id, role: "STAFF", subOutletId: sweets.id, createdBy: admin.id },
    ]);
    return { outletId: outlet.id, foodCourt: foodCourt.id, sweets: sweets.id, outletStock: outletStock.id };
  });

  const ctxFor = (subOutletId: string, userId = owner.userId, role: Ctx["role"] = "OWNER"): Ctx => ({ userId, outletId, subOutletId, role, allowedOutletIds: [outletId], isPlatformAdmin: false });
  const ownerFC = ctxFor(foodCourt);
  const ownerSW = ctxFor(sweets);
  const meenaOutlet = ctxFor(outletStock, invManager.userId, "INVENTORY_MANAGER");
  const meenaFC = ctxFor(foodCourt, invManager.userId, "INVENTORY_MANAGER");
  const meenaSW = ctxFor(sweets, invManager.userId, "INVENTORY_MANAGER");
  // Who receives Outlet Store issues at each sub-outlet, and their context for accepting.
  const receiverAt = new Map([[foodCourt, ctxFor(foodCourt, ravi.userId, "STAFF")], [sweets, ctxFor(sweets, anu.userId, "BILLER")]]);

  console.log("Building the outlet's shared catalog…");
  // [key, name, category, unit, low stock alert, cost per unit]
  type ItemSeed = [string, string, string, string, string, string];
  const foodCourtCatalog: ItemSeed[] = [
    ["maida", "Maida (refined flour)", "Grains & flour", "kg", "10", "42"],
    ["besan", "Besan (gram flour)", "Grains & flour", "kg", "5", "95"],
    ["rice", "Basmati rice", "Grains & flour", "kg", "25", "110"],
    ["milk", "Full cream milk", "Dairy", "ltr", "30", "66"],
    ["paneer", "Paneer", "Dairy", "kg", "5", "360"],
    ["oil", "Sunflower oil", "Oils & fats", "ltr", "15", "150"],
    ["onion", "Onion", "Vegetables", "kg", "20", "35"],
    ["tomato", "Tomato", "Vegetables", "kg", "15", "40"],
  ];
  const sweetsCatalog: ItemSeed[] = [
    ["maida", "Maida (refined flour)", "Grains & flour", "kg", "10", "42"],
    ["besan", "Besan (gram flour)", "Grains & flour", "kg", "10", "95"],
    ["milk", "Full cream milk", "Dairy", "ltr", "20", "66"],
    ["khoya", "Khoya", "Dairy", "kg", "5", "380"],
    ["ghee", "Desi ghee", "Oils & fats", "kg", "8", "640"],
    ["sugar", "Sugar", "Sugar & sweeteners", "kg", "25", "44"],
    ["cashew", "Cashew (W320)", "Dry fruits & spices", "kg", "3", "880"],
    ["cardamom", "Green cardamom", "Dry fruits & spices", "gm", "200", "3.2"],
    ["katli", "Kaju katli", "Finished sweets", "kg", "2", "720"],
    ["jamun", "Gulab jamun", "Finished sweets", "pcs", "60", "9"],
    ["laddu", "Motichoor laddu", "Finished sweets", "kg", "2", "360"],
    ["box", "Sweet box 500 g", "Packaging", "pcs", "100", "12"],
  ];
  async function buildCatalog(ctx: Ctx, list: ItemSeed[]) {
    const unitIds = new Map((await listUnits(ctx)).map((u) => [u.symbol, u.id]));
    // Categories are shared outlet-wide, so reuse any another sub-outlet already created.
    const categoryIds = new Map((await listCategories(ctx)).map((c) => [c.name, c.id]));
    for (const name of new Set(list.map((i) => i[2]))) if (!categoryIds.has(name)) categoryIds.set(name, (await createCategory(ctx, { name })).id);
    const map = new Map<string, { id: string; cost: string }>();
    for (const [key, name, category, unit, alert, cost] of list) {
      const { itemId } = await createItem(ctx, { kind: category === "Finished sweets" ? "PRODUCT" : "RAW_MATERIAL", name, categoryId: categoryIds.get(category)!, baseUnitId: unitIds.get(unit)!, lowStockAlert: alert, parLevel: String(Number(alert) * 3), openingQty: undefined, openingCost: undefined });
      map.set(key, { id: itemId, cost });
    }
    return map;
  }
  // One catalog for the whole outlet: every sub-outlet sees the same items. It is
  // built from Maya Sweets because Outlet Store holds no products.
  const catalog = await buildCatalog(ownerSW, [...new Map([...foodCourtCatalog, ...sweetsCatalog].map((item) => [item[0], item])).values()]);
  const fcItem = new Map(foodCourtCatalog.map(([key]) => [key, catalog.get(key)!]));
  const swItem = new Map(sweetsCatalog.map(([key]) => [key, catalog.get(key)!]));
  const fc = (key: string) => fcItem.get(key)!;
  const sw = (key: string) => swItem.get(key)!;

  console.log("Opening stock…");
  const opening: [Ctx, Map<string, { id: string; cost: string }>, string, string][] = [
    [ownerFC, fcItem, "rice", "60"], [ownerFC, fcItem, "oil", "30"], [ownerFC, fcItem, "onion", "40"], [ownerFC, fcItem, "tomato", "25"], [ownerFC, fcItem, "paneer", "8"], [ownerFC, fcItem, "milk", "40"], [ownerFC, fcItem, "besan", "15"], [ownerFC, fcItem, "maida", "20"],
    [ownerSW, swItem, "sugar", "60"], [ownerSW, swItem, "ghee", "20"], [ownerSW, swItem, "khoya", "10"], [ownerSW, swItem, "cashew", "6"], [ownerSW, swItem, "cardamom", "800"], [ownerSW, swItem, "milk", "30"], [ownerSW, swItem, "besan", "20"], [ownerSW, swItem, "maida", "15"],
    [ownerSW, swItem, "katli", "8"], [ownerSW, swItem, "jamun", "300"], [ownerSW, swItem, "laddu", "6"], [ownerSW, swItem, "box", "400"],
  ];
  for (const [ctx, map, key, qty] of opening) {
    const it = map.get(key)!;
    await postStockMovement(ctx, { itemId: it.id, type: "OPENING", qtyBase: qty, unitCost: it.cost, occurredOn: daysAgo(30), sourceType: "item_opening", sourceId: it.id, idempotencyKey: `opening:${ctx.subOutletId}:${it.id}` });
  }

  console.log("Shared outlet suppliers with bank details…");
  const dairyBank = { accountHolder: "Nandini Dairy Distributors", bankName: "Canara Bank", accountNumber: "0412201004567", ifsc: "CNRB0000412", branch: "Jayanagar" };
  const metroBank = { accountHolder: "Metro Cash and Carry India Pvt Ltd", bankName: "HDFC Bank", accountNumber: "50200012345678", ifsc: "HDFC0000123", branch: "Yeshwanthpur" };
  await createSupplier(ownerFC, { name: "Nandini Dairy Distributors", phone: "+91 98450 11223", paymentTerms: "Weekly settlement, every Monday", itemIds: [fc("milk").id, fc("paneer").id, sw("khoya").id, sw("ghee").id], ...dairyBank });
  await createSupplier(ownerFC, { name: "Metro Cash & Carry", phone: "+91 80 4000 1234", paymentTerms: "Net 15 days", itemIds: [fc("rice").id, fc("oil").id, fc("besan").id, fc("maida").id, sw("sugar").id], ...metroBank });
  await createSupplier(ownerFC, { name: "KR Market Vegetables", phone: "+91 99001 44556", paymentTerms: "Cash on delivery", itemIds: [fc("onion").id, fc("tomato").id] });
  await createSupplier(ownerSW, { name: "Kerala Cashew Traders", phone: "+91 94470 55660", paymentTerms: "50% advance, balance on delivery", itemIds: [sw("cashew").id, sw("cardamom").id] });
  await createSupplier(ownerSW, { name: "PackRight Supplies", phone: "+91 99001 77889", paymentTerms: "Net 30 days", itemIds: [sw("box").id], accountHolder: "PackRight Supplies", bankName: "ICICI Bank", accountNumber: "123405001234", ifsc: "ICIC0001234", branch: "Peenya" });

  console.log("Outlet purchases, stock issues and wastage over 4 weeks…");
  const line = (it: { id: string; cost: string }, qty: string, bump = 1) => ({ itemId: it.id, qty, rate: (Number(it.cost) * bump).toFixed(2) });
  let n = 0;
  const buy = async (ctx: Ctx, day: number, lines: ReturnType<typeof line>[], notes?: string) => {
    const invoiceDate = daysAgo(day);
    const outletLines = lines;
    const key = ++n;
    await createAndPostPurchase(meenaOutlet, { invoiceDate, idempotencyKey: `seed-p-${key}`, notes, lines: outletLines });
    const receiver = receiverAt.get(ctx.subOutletId)!;
    const issued = await sendToSubOutlet(meenaOutlet, {
      toSubOutletId: ctx.subOutletId, receiverId: receiver.userId, occurredOn: invoiceDate, idempotencyKey: `seed-i-${key}`,
      lines: outletLines.map(({ itemId, qty }) => ({ itemId, qty })),
    });
    // The receiver accepted it the same day.
    if (!issued.duplicate) await acceptTransfer(receiver, issued.transferId, { occurredOn: invoiceDate });
  };
  for (let day = 27; day >= 1; day -= 1) {
    if (day % 3 === 0) {
      await buy(meenaFC, day, [line(fc("milk"), String(20 + Math.round(rand() * 10))), line(fc("paneer"), String(3 + Math.round(rand() * 2)), 1 + rand() * 0.04)]);
      await buy(meenaSW, day, [line(sw("milk"), String(15 + Math.round(rand() * 10))), line(sw("khoya"), String(3 + Math.round(rand() * 2))), line(sw("ghee"), "4", 1 + rand() * 0.03)]);
    }
    if (day % 7 === 2) {
      await buy(meenaFC, day, [line(fc("rice"), "25"), line(fc("oil"), "15"), line(fc("besan"), "5")]);
      await buy(meenaSW, day, [line(sw("sugar"), "25", 1 + rand() * 0.05), line(sw("besan"), "10"), line(sw("maida"), "10")]);
    }
    // Vegetables are bought at the market: no supplier on these purchases.
    if (day % 2 === 0) await buy(meenaFC, day, [line(fc("onion"), "12", 0.9 + rand() * 0.2), line(fc("tomato"), "10", 0.85 + rand() * 0.3)], "Market buy");
    if (day === 18 || day === 6) await buy(meenaSW, day, [line(sw("cashew"), "3", 1.02), line(sw("cardamom"), "250")]);

  }
  // Small write-offs post straight away; ones above the outlet threshold wait for the owner.
  for (const [ctx, it, qty, reason, note, day] of [
    [ownerFC, fc("tomato"), "3", "SPOILAGE", "Overripe batch", 20], [ownerFC, fc("milk"), "4", "SPOILAGE", "Curdled after power cut", 12], [ownerSW, sw("jamun"), "20", "BREAKAGE", "Tray dropped", 9], [ownerFC, fc("onion"), "2", "SPOILAGE", undefined, 4], [ownerSW, sw("khoya"), "0.5", "EXPIRY", "Past use-by", 2],
  ] as const) {
    await logWastage(ctx, { itemId: it.id, qty, reason, note, occurredOn: daysAgo(day), idempotencyKey: `seed-w-${ctx.subOutletId}-${it.id}-${day}` });
  }

  console.log("Closing Maya Sweets up to two days ago…");
  await closeDay(meenaSW, daysAgo(2));

  console.log("One issue waiting for Ravi to accept…");
  await createAndPostPurchase(meenaOutlet, { invoiceDate: daysAgo(0), idempotencyKey: "seed-p-pending", notes: "Market buy", lines: [line(fc("onion"), "5"), line(fc("tomato"), "4")] });
  await sendToSubOutlet(meenaOutlet, { toSubOutletId: foodCourt, receiverId: ravi.userId, occurredOn: daysAgo(0), note: "Morning top-up", idempotencyKey: "seed-i-pending", lines: [{ itemId: fc("onion").id, qty: "5" }, { itemId: fc("tomato").id, qty: "4" }] });

  // Spread created_at across business hours so activity feeds look real.
  await asAdmin(async (tx) => {
    await tx.execute(sql`update stock_movements set created_at = (occurred_on + time '08:30' + (random() * interval '10 hours')) at time zone 'Asia/Kolkata' where outlet_id = ${outletId} and occurred_on < (now() at time zone 'Asia/Kolkata')::date`);
    await tx.execute(sql`update wastage_entries set created_at = (occurred_on + time '09:00' + (random() * interval '9 hours')) at time zone 'Asia/Kolkata' where outlet_id = ${outletId} and occurred_on < (now() at time zone 'Asia/Kolkata')::date`);
    await tx.execute(sql`update transfers set created_at = (occurred_on + time '07:00' + (random() * interval '4 hours')) at time zone 'Asia/Kolkata', dispatched_at = (occurred_on + time '07:00') at time zone 'Asia/Kolkata' where outlet_id = ${outletId} and type = 'SUB_OUTLET'`);
  });

  await seedDemoBilling({ id: outletId, code: DEMO_OUTLET_ID, createdBy: admin.id }, DEMO_PIN);

  console.log(`
Demo data ready: Maya Foods (Outlet ID ${DEMO_OUTLET_ID}), sub-outlets Main Sub Outlet and Maya Sweets.

  Owner               email priya@outlett.local   password ${DEMO_PASSWORD}
  Inventory Manager   username meena             PIN ${DEMO_PIN}
  Accountant          username sunil             PIN ${DEMO_PIN}
  Staff (Main)        username ravi              PIN ${DEMO_PIN}
  Staff (Sweets)      username anu               PIN ${DEMO_PIN}

  Raw materials, units and categories are shared by every sub-outlet; stock reaches a
  sub-outlet when Outlet Store issues it to someone there and they accept it. One issue
  is waiting for Ravi to accept.
`);
  await pool.end();
}

main().catch(async (error) => {
  console.error(error);
  process.exitCode = 1;
});
