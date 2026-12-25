import assert from "node:assert/strict";
import test from "node:test";
import { canUseBillingApp, effectiveBillingPermissions, parseBillingPermissions } from "@outlett/auth/billing-permissions";
import { billItemsSchema, kotSchema, orderSearchSchema, settleSchema } from "@outlett/validators/billing";
import { isCalendarDate } from "@outlett/validators/dates";
import { monthSchema } from "@outlett/validators/salaries";

test("date filters accept real dates and times without normalizing invalid input", () => {
  assert.equal(isCalendarDate("2028-02-29"), true);
  assert.equal(isCalendarDate("2026-02-29"), false);
  assert.equal(isCalendarDate("0000-01-01"), false);
  assert.equal(monthSchema.safeParse("2026-13").success, false);
  assert.equal(orderSearchSchema.safeParse({ from: "2026-12-18T23:59" }).success, true);
  assert.equal(orderSearchSchema.safeParse({ from: "2026-12-18T25:00" }).success, false);
  assert.equal(orderSearchSchema.safeParse({ to: "2026-04-31T12:00" }).success, false);
});

test("new orders accept initial charges while later KOTs leave existing charges alone", () => {
  const input = { type: "TAKEAWAY", items: [{ menuItemId: "10000000-0000-4000-8000-000000000001", qty: 1 }] };
  const orderId = "20000000-0000-4000-8000-000000000001";
  assert.equal(kotSchema.safeParse({ ...input, packingCharge: "12.50", tip: "5" }).success, true);
  assert.equal(kotSchema.safeParse({ ...input, tip: "-1" }).success, false);
  assert.equal(kotSchema.safeParse({ ...input, orderId }).success, true);
  assert.equal(kotSchema.safeParse({ ...input, orderId, packingCharge: "12.50" }).success, false);
});

test("pickup and delivery are automatic in Billing and excluded from Captain", () => {
  const pickupAndDelivery = ["order:pickup", "order:delivery"];
  const stored = ["bill:reports"];
  assert.deepEqual(effectiveBillingPermissions("BILLER", stored), [...stored, ...pickupAndDelivery]);
  assert.deepEqual(effectiveBillingPermissions("BILLER", ["order:delivery"]), pickupAndDelivery);
  assert.deepEqual(effectiveBillingPermissions("BILLER", []), []);
  assert.deepEqual(effectiveBillingPermissions("WAITER", [...stored, ...pickupAndDelivery]), stored);
  assert.deepEqual(effectiveBillingPermissions("WAITER", pickupAndDelivery), []);
  assert.deepEqual(parseBillingPermissions([...stored, ...pickupAndDelivery]), stored);

  const legacyStaff = effectiveBillingPermissions("STAFF", ["order:pickup"]);
  assert.equal(canUseBillingApp("STAFF", legacyStaff, "pos"), true);
  assert.equal(canUseBillingApp("STAFF", legacyStaff, "captain"), false);
});

test("direct bills validate the optional cart discount", () => {
  const input = { type: "TAKEAWAY", items: [{ menuItemId: "10000000-0000-4000-8000-000000000001", qty: 1 }] };
  assert.equal(billItemsSchema.parse({ ...input, discount: "12.50" }).discount, "12.50");
  assert.equal(billItemsSchema.safeParse({ ...input, discount: "-1" }).success, false);
  assert.equal(billItemsSchema.safeParse({ ...input, items: [] }).success, false);
});

test("settlement accepts a tip while preserving payments that omit it", () => {
  const amounts = { cash: "112.50", upi: "", card: "", other: "" };
  assert.equal(settleSchema.parse(amounts).tip, undefined);
  assert.equal(settleSchema.parse({ ...amounts, tip: "12.50" }).tip, "12.50");
  assert.equal(settleSchema.parse({ ...amounts, tip: "" }).tip, "0");
  assert.equal(settleSchema.safeParse({ ...amounts, tip: "-1" }).success, false);
  assert.equal(settleSchema.safeParse({ ...amounts, tip: "1.234" }).success, false);
});
