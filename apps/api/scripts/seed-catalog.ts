/**
 * Loads the restaurant raw-material list into an existing outlet (default: Maya Foods)
 * and gives it two weeks of stock activity to check: opening stock in Outlet Store,
 * vendor purchases, issues from Outlet Store to Main Sub Outlet (accepted by the
 * receiver), a little wastage, and one issue still waiting to be accepted.
 *
 *   pnpm --filter @outlett/core db:seed:catalog              # Maya Foods
 *   pnpm --filter @outlett/core db:seed:catalog <outlet-slug>
 *
 * Safe to run again: existing categories, units, items and vendors are reused and
 * every stock posting has an idempotency key, so nothing is posted twice.
 */
import { config } from "dotenv";

config({ path: ["../../.env.local", "../../.env"] });

const DEMO_PIN = process.env.DEMO_PIN || "246810";
const OUTLET_SLUG = process.argv[2] || "maya-foods";

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

function daysAgo(n: number) {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/** [name, unit symbol, low-stock alert, cost per unit (₹)] */
type Row = [string, string, number, number];

/**
 * The supplied list with units corrected where they were clearly wrong (the
 * Groceries and Masala columns had slipped), duplicates merged, spellings fixed,
 * items moved to the right category, and a few common items added (marked "added").
 * Miscellaneous (AC service, bills, plumbing, …) are expenses, not stock, so they are not items.
 */
const CATALOG: Record<string, Row[]> = {
  Dairy: [
    ["Amul Butter", "kg", 2, 520],
    ["Amul Cream", "pkt", 6, 68],
    ["Amul Milk", "pkt", 20, 34],
    ["Ananda Ghee", "pkt", 4, 640],
    ["Chaap", "kg", 3, 220],
    ["Cheese Dressing", "btl", 2, 240], // was Box
    ["Cheese Slice", "pkt", 4, 150], // was Ltr
    ["Dahi", "kg", 5, 70],
    ["Delicious Butter", "box", 2, 260],
    ["Madhusudan Ghee", "pkt", 4, 610],
    ["Mozzarella Cheese", "pkt", 4, 420], // spelling
    ["Paneer", "kg", 4, 360],
  ],
  Groceries: [
    ["Achaar", "kg", 2, 180], // was Pkt
    ["Ararot", "kg", 1, 120],
    ["Arhar Dal", "kg", 10, 150],
    ["Atta", "kg", 20, 38], // added
    ["Badam", "kg", 1, 850],
    ["Baking Soda", "pkt", 3, 35], // added
    ["Besan", "kg", 5, 95], // added
    ["Black Salt", "kg", 1, 60],
    ["Blueberry Crush", "btl", 2, 290], // was Kg
    ["Bread", "pkt", 6, 45], // was Kg
    ["Bread Crumbs", "kg", 2, 110],
    ["Buns", "pkt", 6, 40],
    ["Chana Dal", "kg", 5, 105], // was Pkt
    ["Chilli Flakes", "pkt", 5, 60],
    ["Chocolate Crush", "btl", 2, 310], // was Kg
    ["Coffee Pouch", "pkt", 4, 160], // was Kg
    ["Coffee Powder", "kg", 1, 900],
    ["Food Color", "gm", 100, 1.2], // was Kg
    ["Green Chilli Sauce", "btl", 3, 95], // added
    ["Ice Cream", "ltr", 4, 220], // was Kg
    ["Kaju", "kg", 1, 900],
    ["Kaju Tukda", "kg", 1, 720],
    ["Kitkat", "pcs", 24, 25], // was Pkt
    ["Magaj", "kg", 1, 780], // was Pkt
    ["Maida", "kg", 10, 42], // added
    ["Mayonnaise", "kg", 3, 190], // was Pcs
    ["Mishri", "kg", 1, 90], // was Pkt
    ["Mix Dal", "kg", 3, 120], // was Pkt
    ["Mojito Syrup", "btl", 2, 280], // was Mojito, Pkt
    ["Noodles", "pkt", 10, 55],
    ["Oregano", "pkt", 10, 8], // was Pcs (sachets)
    ["Oreo", "pkt", 12, 30], // was Kg
    ["Papad", "kg", 1, 300],
    ["Pasta", "kg", 3, 140], // was Pkt
    ["Peanuts", "kg", 2, 140], // was Ltr
    ["Pineapple Crush", "btl", 2, 270], // was Pkt
    ["Pista", "kg", 1, 1300], // was Btl
    ["Pizza Pasta Sauce", "kg", 2, 210],
    ["Pizza Sauce", "kg", 2, 190], // was Pkt
    ["Rajma", "kg", 5, 140], // was Box
    ["Red Chilli Sauce", "btl", 3, 90], // added
    ["Refined Oil", "ltr", 15, 145], // listed twice; was Pkt
    ["Rumali Roti", "pkt", 5, 60], // was Btl
    ["Salt", "kg", 5, 25], // was Pkt
    ["Sarso Tel", "ltr", 5, 175], // was Kg
    ["Schezwan Sauce", "kg", 2, 230], // added
    ["Soya Chunks", "kg", 2, 110], // was Soya Bean, Btl
    ["Soya Sauce", "btl", 3, 85], // added
    ["Staff Rice", "kg", 20, 45], // was Btl
    ["Strawberry Crush", "btl", 2, 280], // spelling; was Btl
    ["Sugar", "kg", 15, 44], // added
    ["Sweet Corn", "kg", 2, 160], // was Btl
    ["Table Rice", "kg", 15, 110], // was Btl
    ["Tandoori Mayonnaise", "kg", 2, 230], // was Pcs
    ["Tea Leaves", "kg", 2, 480], // added
    ["Tomato Ketchup Bottle", "btl", 6, 120], // was Pcs
    ["Tomato Ketchup Pouch", "pkt", 4, 160], // was Pcs
    ["Urad Dal", "kg", 5, 130],
    ["Vanilla Frappe Powder", "kg", 1, 650], // was Btl
    ["Vinegar", "btl", 3, 45], // was Box
    ["Water", "btl", 48, 10],
  ],
  Vegetables: [
    ["Beetroot", "kg", 2, 40], // was Gm
    ["Bottle Gourd", "kg", 3, 30],
    ["Brinjal", "kg", 3, 35], // was Pkt, in Groceries
    ["Cabbage", "kg", 5, 25],
    ["Capsicum", "kg", 4, 70],
    ["Carrot", "kg", 4, 45],
    ["Cauliflower", "kg", 4, 40],
    ["Coriander Leaves", "kg", 1, 80], // added
    ["Cucumber", "kg", 3, 35],
    ["Garlic", "kg", 2, 180],
    ["Ginger", "kg", 2, 120],
    ["Green Chilli", "kg", 2, 80], // added
    ["Green Onion", "kg", 1, 60],
    ["Lemon", "kg", 2, 90],
    ["Mushroom", "pkt", 6, 45],
    ["Okra", "kg", 3, 50],
    ["Onion", "kg", 25, 35], // added
    ["Peas", "kg", 3, 90],
    ["Petha", "kg", 2, 35],
    ["Potato", "kg", 25, 28], // added
    ["Pudina", "kg", 1, 70],
    ["Tinde", "kg", 2, 50],
    ["Tomato", "kg", 20, 40], // added
  ],
  Masala: [
    ["Ajinomoto", "pkt", 3, 90], // spelling
    ["Black Pepper Powder", "pkt", 3, 85],
    ["Chaat Masala", "pkt", 5, 70],
    ["Dalchini", "gm", 250, 0.6], // was Pkt
    ["Degi Mirch", "pkt", 4, 95],
    ["Dhaniya Powder", "kg", 2, 240], // was Gm
    ["Dhaniya Sabut", "kg", 1, 180], // was in Groceries
    ["Elaichi Green", "gm", 200, 3.2],
    ["Elaichi Large", "gm", 200, 1.8],
    ["Garam Masala", "pkt", 4, 90], // was Gm
    ["Haldi", "kg", 2, 260], // was Gm
    ["Javitri", "gm", 100, 3.5],
    ["Jeera", "kg", 2, 450], // was Gm
    ["Jeera Powder", "kg", 1, 520],
    ["Kali Mirch Sabut", "kg", 1, 900],
    ["Kasuri Methi", "pkt", 4, 60], // spelling; was Kg
    ["Kitchen King Masala", "pkt", 4, 80], // was Kg
    ["Laung", "gm", 200, 1.4], // was Kg
    ["Maggi Masala", "pkt", 10, 5], // was Kg (sachets)
    ["Red Chilli Powder", "kg", 2, 320],
    ["Red Chilli Sabut", "kg", 1, 280], // was Pkt
    ["Saunf", "kg", 1, 220], // was Sauf, in Groceries
    ["Star Anise", "gm", 100, 1.6], // was "Star Food"
    ["White Pepper Powder", "pkt", 2, 140],
  ],
  // Added category: Nirma and Vim Bar moved here from Groceries.
  "Cleaning & Housekeeping": [
    ["Floor Cleaner (Phenyl)", "ltr", 5, 60], // added
    ["Garbage Bag", "pkt", 5, 90], // added
    ["Hand Wash", "ltr", 2, 120], // added
    ["Nirma", "kg", 2, 70], // was Pkt
    ["Scrub Pad", "pcs", 10, 15], // added
    ["Vim Bar", "pcs", 10, 20], // was Kg
  ],
  // "Disposal" in the list had no items: filled with common restaurant disposables.
  Disposables: [
    ["Aluminium Foil Roll", "pcs", 4, 240],
    ["Butter Paper", "pkt", 3, 110],
    ["Carry Bag (Medium)", "kg", 2, 180],
    ["Cling Wrap Roll", "pcs", 2, 320],
    ["Foil Container 450 ml", "pcs", 100, 4.5],
    ["Paper Cup 150 ml", "pcs", 200, 1.2],
    ["Paper Plate", "pkt", 5, 60],
    ["Plastic Spoon", "pkt", 5, 45],
    ["Straw", "pkt", 4, 40],
    ["Tissue Paper", "pkt", 10, 35],
  ],
  Stationery: [
    ["Bill Book", "pcs", 2, 80],
    ["Calculator", "pcs", 0, 350],
    ["Carbon Paper", "pkt", 1, 90], // was Pcs (sold in packs)
    ["Diary", "pcs", 1, 150],
    ["Notebook", "pcs", 2, 50], // was "Copy"
    ["Pen", "pcs", 5, 10],
    ["Stapler", "pcs", 0, 120],
    ["Stapler Pin", "box", 2, 20], // was Pcs
    ["Tape", "pcs", 2, 30],
    ["Thermal Paper Roll", "pcs", 10, 35], // added, for the billing printer
  ],
  Fuel: [
    ["Coal", "kg", 20, 45], // was Ltr
    ["LPG Cylinder 19 kg", "pcs", 2, 1750], // was LPG Large
    ["LPG Cylinder 5 kg", "pcs", 1, 560], // was LPG Small
    ["Petrol", "ltr", 0, 105], // was Kg
  ],
};

const COUNTABLE = new Set(["pcs", "pkt", "box", "btl"]);
const NEW_UNITS = [{ name: "Box", symbol: "box" }, { name: "Bottle", symbol: "btl" }];

/** Quantity text in the item's unit: whole numbers for countable units, one decimal for weights. */
const qtyText = (n: number, unit: string) => (COUNTABLE.has(unit) || unit === "gm" ? String(Math.round(n)) : n.toFixed(1).replace(/\.0$/, ""));

async function main() {
  const { and, eq, sql } = await import("drizzle-orm");
  const { db, pool } = await import("@outlett/database");
  const schema = await import("@outlett/database/schema");
  const { provisionAuthUser } = await import("../src/modules/auth/services/users");
  const { createItem } = await import("../src/modules/inventory/services/items");
  const { createCategory, createUnit, listCategories, listUnits } = await import("../src/modules/inventory/services/catalog");
  const { createSupplier } = await import("../src/modules/inventory/services/suppliers");
  const { createAndPostPurchase } = await import("../src/modules/inventory/services/purchases");
  const { logWastage } = await import("../src/modules/inventory/services/wastage");
  const { postStockMovement } = await import("../src/modules/inventory/services/stock");
  const { acceptTransfer, sendToSubOutlet } = await import("../src/modules/inventory/services/transfers");
  type Ctx = import("@outlett/auth/context").RequestContext;

  const asAdmin = <T,>(fn: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<T>) =>
    db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
      return fn(tx);
    });

  const found = await asAdmin(async (tx) => {
    const [outlet] = await tx.select({ id: schema.outlets.id, code: schema.outlets.outletCode, name: schema.outlets.name }).from(schema.outlets).where(eq(schema.outlets.slug, OUTLET_SLUG)).limit(1);
    if (!outlet) return null;
    const subs = await tx.select({ id: schema.subOutlets.id, name: schema.subOutlets.name, store: schema.subOutlets.outletStock }).from(schema.subOutlets).where(and(eq(schema.subOutlets.outletId, outlet.id), eq(schema.subOutlets.active, true)));
    const [owner] = await tx.select({ userId: schema.memberships.userId }).from(schema.memberships).where(and(eq(schema.memberships.outletId, outlet.id), eq(schema.memberships.role, "OWNER"))).limit(1);
    return { outlet, subs, owner };
  });
  if (!found) throw new Error(`No outlet with slug "${OUTLET_SLUG}". Run pnpm db:seed first.`);
  const { outlet, subs, owner } = found;
  if (!owner) throw new Error(`${outlet.name} has no owner.`);
  const store = subs.find((s) => s.store);
  const kitchen = subs.find((s) => !s.store);
  if (!store || !kitchen) throw new Error(`${outlet.name} needs an Outlet Store and at least one sub-outlet.`);
  console.log(`Loading the catalog into ${outlet.name} (Outlet ID ${outlet.code}); issues go to ${kitchen.name}.`);

  // Issues need a Biller, Waiter or Staff member at the receiving sub-outlet.
  const receiverId = await asAdmin(async (tx) => {
    const res = await tx.execute<{ user_id: string }>(sql`select user_id from memberships where outlet_id = ${outlet.id} and sub_outlet_id = ${kitchen.id} and status = 'ACTIVE' and role in ('STAFF', 'BILLER', 'WAITER') limit 1`);
    return res.rows[0]?.user_id ?? null;
  }) ?? await (async () => {
    const ravi = await provisionAuthUser({ name: "Ravi Kumar", email: `ravi.${outlet.code}@outlett.local`, password: DEMO_PIN, outletCode: outlet.code, username: "ravi" });
    await db.update(schema.users).set({ mustChangePassword: false }).where(eq(schema.users.id, ravi.userId));
    await asAdmin((tx) => tx.insert(schema.memberships).values({ userId: ravi.userId, outletId: outlet.id, role: "STAFF", subOutletId: kitchen.id, createdBy: owner.userId }));
    console.log(`  Added Ravi Kumar (Staff at ${kitchen.name}), username ravi, PIN ${DEMO_PIN}`);
    return ravi.userId;
  })();

  const ctxFor = (subOutletId: string, userId: string, role: Ctx["role"]): Ctx => ({ userId, outletId: outlet.id, subOutletId, role, allowedOutletIds: [outlet.id], isPlatformAdmin: false });
  const ownerStore = ctxFor(store.id, owner.userId, "OWNER");
  const ownerKitchen = ctxFor(kitchen.id, owner.userId, "OWNER");
  const receiver = ctxFor(kitchen.id, receiverId, "STAFF");

  console.log("Units and categories…");
  const unitIds = new Map((await listUnits(ownerStore)).map((u) => [u.symbol.toLowerCase(), u.id]));
  for (const u of NEW_UNITS) if (!unitIds.has(u.symbol)) unitIds.set(u.symbol, (await createUnit(ownerStore, u)).id);
  const categoryIds = new Map((await listCategories(ownerStore)).map((c) => [c.name.toLowerCase(), c.id]));
  for (const name of Object.keys(CATALOG)) if (!categoryIds.has(name.toLowerCase())) categoryIds.set(name.toLowerCase(), (await createCategory(ownerStore, { name })).id);

  console.log("Raw materials…");
  const existing = await asAdmin((tx) => tx.select({ id: schema.items.id, name: schema.items.name }).from(schema.items).where(and(eq(schema.items.outletId, outlet.id), sql`${schema.items.deletedAt} is null`)));
  const idByName = new Map(existing.map((i) => [i.name.toLowerCase(), i.id]));
  type Item = { id: string; name: string; unit: string; alert: number; cost: number; category: string };
  const all: Item[] = [];
  let created = 0;
  for (const [category, rows] of Object.entries(CATALOG)) {
    for (const [name, unit, alert, cost] of rows) {
      let id = idByName.get(name.toLowerCase());
      if (!id) {
        id = (await createItem(ownerStore, { kind: "RAW_MATERIAL", name, categoryId: categoryIds.get(category.toLowerCase())!, baseUnitId: unitIds.get(unit)!, lowStockAlert: String(alert), parLevel: String(alert * 3), openingQty: undefined, openingCost: undefined })).itemId;
        created += 1;
      }
      all.push({ id, name, unit, alert, cost, category });
    }
  }
  console.log(`  ${created} created, ${all.length - created} already there.`);
  const byName = new Map(all.map((i) => [i.name, i]));
  const item = (name: string) => byName.get(name)!;
  const inCat = (...cats: string[]) => all.filter((i) => cats.includes(i.category));

  console.log("Vendors…");
  const vendorNames = new Set((await asAdmin((tx) => tx.select({ name: schema.suppliers.name }).from(schema.suppliers).where(eq(schema.suppliers.outletId, outlet.id)))).map((s) => s.name));
  const vendors: [string, string, string, Item[], Record<string, string>?][] = [
    ["Amul Parlour Distributors", "+91 98110 22334", "Weekly settlement, every Monday", inCat("Dairy"), { accountHolder: "Amul Parlour Distributors", bankName: "State Bank of India", accountNumber: "38291045567", ifsc: "SBIN0001234", branch: "Karol Bagh" }],
    ["Metro Cash & Carry", "+91 11 4000 1234", "Net 15 days", inCat("Groceries", "Cleaning & Housekeeping"), { accountHolder: "Metro Cash and Carry India Pvt Ltd", bankName: "HDFC Bank", accountNumber: "50200012345678", ifsc: "HDFC0000123", branch: "Mukundpur" }],
    ["Azadpur Mandi Vegetables", "+91 99100 44556", "Cash on delivery", inCat("Vegetables")],
    ["Khari Baoli Spices", "+91 98730 66778", "50% advance, balance on delivery", inCat("Masala").concat(["Kaju", "Kaju Tukda", "Badam", "Pista", "Magaj"].map(item))],
    ["PackRight Disposables", "+91 99001 77889", "Net 30 days", inCat("Disposables", "Stationery"), { accountHolder: "PackRight Supplies", bankName: "ICICI Bank", accountNumber: "123405001234", ifsc: "ICIC0001234", branch: "Naraina" }],
    ["Indane Gas Agency", "+91 1800 2333 555", "Cash on delivery", inCat("Fuel")],
  ];
  for (const [name, phone, paymentTerms, list, bank] of vendors) {
    if (!vendorNames.has(name)) await createSupplier(ownerStore, { name, phone, paymentTerms, itemIds: list.map((i) => i.id), ...bank });
  }

  // Opening stock two weeks ago. Most items start around par level; a few start
  // low and a few at zero so the low-stock and out-of-stock views have something to show.
  console.log("Opening stock in Outlet Store…");
  const OUT = new Set(["Pista", "Vanilla Frappe Powder", "Calculator", "Petrol"]);
  const LOW = new Set(["Paneer", "Refined Oil", "Haldi", "Tissue Paper", "Thermal Paper Roll", "Garbage Bag", "Mozzarella Cheese"]);
  const openQty = new Map<string, number>();
  for (const it of all) {
    if (OUT.has(it.name)) continue;
    const base = Math.max(it.alert, COUNTABLE.has(it.unit) ? 2 : 1);
    const qty = Number(qtyText(LOW.has(it.name) ? base * 0.8 : base * (2.5 + rand() * 2), it.unit));
    if (qty <= 0) continue;
    openQty.set(it.id, qty);
    await postStockMovement(ownerStore, { itemId: it.id, type: "OPENING", qtyBase: String(qty), unitCost: String(it.cost), occurredOn: daysAgo(14), sourceType: "item_opening", sourceId: it.id, idempotencyKey: `opening:${store.id}:${it.id}` });
  }

  // Purchases land in Outlet Store; issues move stock to the kitchen and wait for the receiver.
  const line = (it: Item, qty: number, bump = 1) => ({ itemId: it.id, qty: qtyText(qty, it.unit), rate: (it.cost * bump).toFixed(2) });
  const buy = (day: number, key: string, lines: ReturnType<typeof line>[], notes?: string) =>
    createAndPostPurchase(ownerStore, { invoiceDate: daysAgo(day), idempotencyKey: `catalog-p-${outlet.code}-${key}`, notes, lines });
  const issue = async (day: number, key: string, lines: { itemId: string; qty: string }[], note?: string, accept = true) => {
    const res = await sendToSubOutlet(ownerStore, { toSubOutletId: kitchen.id, receiverId, occurredOn: daysAgo(day), note, idempotencyKey: `catalog-i-${outlet.code}-${key}`, lines });
    if (accept && !res.duplicate) await acceptTransfer(receiver, res.transferId, { occurredOn: daysAgo(day) });
  };

  console.log("Two weeks of purchases and issues to the kitchen…");
  const veg = inCat("Vegetables");
  const dairy = inCat("Dairy");
  // Dry stock is issued twice from what Outlet Store holds: about a third each time.
  const dry = inCat("Groceries", "Masala", "Cleaning & Housekeeping", "Disposables", "Stationery").filter((i) => openQty.has(i.id));
  const dryIssue = (frac: number) => dry
    .map((i) => ({ itemId: i.id, qty: qtyText(Math.floor(openQty.get(i.id)! * frac * 10) / 10, i.unit) }))
    .filter((l) => Number(l.qty) > 0);

  for (let day = 13; day >= 1; day -= 1) {
    if (day % 2 === 1) {
      const lines = veg.filter(() => rand() < 0.7).map((v) => line(v, Math.max(v.alert, 1) * (1 + rand()), 0.85 + rand() * 0.3));
      await buy(day, `veg-${day}`, lines, "Mandi buy");
      await issue(day, `veg-${day}`, lines.map(({ itemId, qty }) => ({ itemId, qty })), "Fresh vegetables");
    }
    if (day % 3 === 0) {
      const lines = dairy.filter(() => rand() < 0.6).map((d) => line(d, Math.max(d.alert, 2) * (0.8 + rand() * 0.6), 1 + rand() * 0.03));
      await buy(day, `dairy-${day}`, lines);
      await issue(day, `dairy-${day}`, lines.map(({ itemId, qty }) => ({ itemId, qty })), "Dairy");
    }
  }
  await issue(12, "dry-1", dryIssue(0.35), "Weekly dry stock");
  await buy(9, "metro-1", ["Refined Oil", "Atta", "Maida", "Table Rice", "Staff Rice", "Sugar", "Arhar Dal", "Rajma", "Tomato Ketchup Bottle", "Mayonnaise", "Water"].map((n) => line(item(n), item(n).alert * 2, 1 + rand() * 0.04)), "Monthly stock-up");
  await buy(8, "spices-1", ["Red Chilli Powder", "Dhaniya Powder", "Jeera", "Garam Masala", "Kaju", "Badam"].map((n) => line(item(n), item(n).alert * 2)));
  await buy(7, "gas-1", [line(item("LPG Cylinder 19 kg"), 3), line(item("Coal"), 40)]);
  await issue(7, "gas-1", [{ itemId: item("LPG Cylinder 19 kg").id, qty: "2" }, { itemId: item("Coal").id, qty: "30" }], "Fuel for tandoor and range");
  await issue(5, "dry-2", dryIssue(0.3), "Weekly dry stock");
  await buy(4, "packright-1", ["Foil Container 450 ml", "Paper Cup 150 ml", "Paper Plate", "Straw"].map((n) => line(item(n), item(n).alert * 3)));

  console.log("Wastage at the kitchen…");
  for (const [name, qty, reason, note, day] of [
    ["Tomato", "2", "SPOILAGE", "Overripe crate", 10],
    ["Paneer", "0.5", "EXPIRY", "Past use-by", 6],
    ["Amul Milk", "3", "SPOILAGE", "Curdled after power cut", 3],
    ["Tomato Ketchup Bottle", "1", "BREAKAGE", "Bottle dropped", 2],
  ] as const) {
    const it = item(name);
    await logWastage(ownerKitchen, { itemId: it.id, qty, reason, note, occurredOn: daysAgo(day), idempotencyKey: `catalog-w-${outlet.code}-${it.id}-${day}` }).catch((e: Error) => console.warn(`  Skipped wastage of ${name}: ${e.message}`));
  }

  console.log("Today's morning issue, waiting for the receiver to accept…");
  const todayLines = [line(item("Onion"), 10), line(item("Potato"), 10), line(item("Tomato"), 8), line(item("Green Chilli"), 1), line(item("Coriander Leaves"), 1)];
  await buy(0, "veg-today", todayLines, "Mandi buy");
  await issue(0, "veg-today", todayLines.map(({ itemId, qty }) => ({ itemId, qty })), "Morning top-up", false);

  // Spread created_at across business hours so activity feeds look real.
  await asAdmin(async (tx) => {
    await tx.execute(sql`update stock_movements set created_at = (occurred_on + time '08:30' + (random() * interval '10 hours')) at time zone 'Asia/Kolkata' where outlet_id = ${outlet.id} and occurred_on < (now() at time zone 'Asia/Kolkata')::date`);
    await tx.execute(sql`update transfers set created_at = (occurred_on + time '07:00' + (random() * interval '4 hours')) at time zone 'Asia/Kolkata', dispatched_at = (occurred_on + time '07:00') at time zone 'Asia/Kolkata' where outlet_id = ${outlet.id} and type = 'SUB_OUTLET' and occurred_on < (now() at time zone 'Asia/Kolkata')::date`);
  });

  console.log(`Done: ${Object.keys(CATALOG).length} categories, ${all.length} raw materials in ${outlet.name}.`);
  await pool.end();
}

main().catch(async (error) => {
  console.error(error);
  process.exitCode = 1;
});
