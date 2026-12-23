import test from "node:test";
import assert from "node:assert/strict";
import { quote, type Cart } from "./core";
import { can } from "./access";
test("devis XOF et avantages", () => {
  assert.equal(quote({ 0: 1 }).total, 3100);
  assert.equal(
    quote({ 0: 1, 4: 2 }, [() => ({ freeDelivery: true, discount: 200 })])
      .total,
    3400,
  );
});
test("panier invalide", () => {
  for (const cart of [
    { 0: 1, 1: 1 },
    { 0: -1 },
    { 9: 1 },
    { 0: 1.5 },
  ] as Cart[])
    assert.throws(() => quote(cart));
});
test("périmètre des rôles", () => {
  assert.ok(!can({ role: "client", id: "a" }, "history", { owner: "b" }));
  assert.ok(
    !can({ role: "kitchen", id: "a", restaurant: "1" }, "prepare", {
      restaurant: "2",
    }),
  );
  assert.ok(!can({ role: "visitor", id: "a" }, "order"));
});
