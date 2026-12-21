import assert from "node:assert/strict";
import test from "node:test";
import { kotSchema, orderSearchSchema } from "@outlett/validators/billing";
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
