import assert from "node:assert/strict";
import test from "node:test";
import { billingOrdersOperationSchemas } from "../modules/billing/schemas/billing-orders-operation";
import { inventoryOperationSchemas } from "../modules/inventory/schemas/inventory-operation";
import { parseOperationInput } from "./operation-schema";

test("operation schemas preserve JSON tuple arity and nullable optional arguments", () => {
  assert.deepEqual(parseOperationInput(billingOrdersOperationSchemas.sendKotAction, ["outlet", { items: [] }]).args, ["outlet", { items: [] }]);
  assert.throws(() => parseOperationInput(billingOrdersOperationSchemas.sendKotAction, ["outlet"]), { message: "Invalid request arguments." });
  assert.throws(() => parseOperationInput(billingOrdersOperationSchemas.sendKotAction, ["outlet", {}, null]), { message: "Invalid request arguments." });
  const optional = inventoryOperationSchemas.loadPurchaseDayLogsAction;
  assert.deepEqual(parseOperationInput(optional, ["outlet", "2026-12-18"]).args, ["outlet", "2026-12-18"]);
  assert.deepEqual(parseOperationInput(optional, ["outlet", "2026-12-18", null]).args, ["outlet", "2026-12-18", null]);
});

test("multipart operations still require a form and preserve its files", () => {
  const schema = inventoryOperationSchemas.createSupplierAction;
  const args = ["outlet", null, null];
  assert.throws(() => parseOperationInput(schema, args), { message: "Invalid request arguments." });
  const form = new FormData();
  form.set("paymentQr", new File(["test"], "qr.png"));
  assert.equal(parseOperationInput(schema, args, form).form, form);
});
