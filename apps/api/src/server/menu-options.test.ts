import assert from "node:assert/strict";
import { test } from "node:test";

import { menuOptions, type MenuVariant } from "@outlett/types/menu";

const variant: MenuVariant = {
  id: "half", name: "Half", price: "120.00", active: true, unavailableAreas: [],
};

test("ordering offers variant prices exclusively when an item has variants", () => {
  const item = { name: "Pilaf", price: "90.00", details: { variants: [variant] } };
  assert.deepEqual(menuOptions(item), [{ id: "half", name: "Pilaf · Half", price: "120.00" }]);
  assert.deepEqual(menuOptions({ ...item, details: { variants: [] } }), [{ name: "Pilaf", price: "90.00" }]);
});

test("unavailable variants do not fall back to the base price", () => {
  const item = { name: "Pilaf", price: "90.00", details: { variants: [
    { ...variant, unavailableAreas: ["delivery"] },
    { ...variant, id: "full", catalogActive: false },
    { ...variant, id: "family", active: false },
  ] } };
  assert.deepEqual(menuOptions(item, "delivery"), []);
});
