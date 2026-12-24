import test from "node:test";
import assert from "node:assert/strict";
import {
  defaults,
  parseHours,
  parsePhone,
  quote,
  usable,
  withinHours,
  type Catalog,
} from "./core";
import { can } from "./access";
const dish = (
  id: string,
  restaurant: string,
  price: number,
  available = true,
) => ({
  id,
  restaurant,
  price,
  available,
  name: id,
  category: 1,
  image: "",
  description: "",
  options: [],
});
const catalog: Catalog = {
  restaurants: [],
  dishes: [
    dish("a", "1", 2500),
    dish("b", "1", 500),
    dish("c", "2", 900),
    dish("d", "1", 900, false),
  ],
  settings: defaults,
};
test("devis XOF, frais réglables et avantages", () => {
  assert.equal(quote({ a: 1 }, catalog).total, 3100);
  const free = {
    ...catalog,
    settings: { ...defaults, delivery: 0, service: 0 },
  };
  assert.equal(quote({ a: 1 }, free).total, 2500);
  assert.equal(
    quote({ a: 1, b: 2 }, catalog, [
      () => ({ freeDelivery: true, discount: 200 }),
    ]).total,
    3400,
  );
});
test("panier invalide, épuisé ou retiré", () => {
  for (const cart of [
    { a: 1, c: 1 },
    { a: -1 },
    { z: 1 },
    { a: 1.5 },
    { d: 1 },
  ] as Record<string, number>[]) {
    assert.throws(() => quote(cart, catalog));
    assert.deepEqual(usable(cart, catalog), {});
  }
  assert.deepEqual(usable(null, catalog), {});
});
test("numéros burkinabè", () => {
  for (const s of ["70 00 00 00", "+226 70000000", "0022670000000"])
    assert.equal(parsePhone(s), "+22670000000");
  for (const s of ["7000000", "+33612345678", "", null, "7000000a"])
    assert.equal(parsePhone(s), null);
});
test("périmètre des rôles", () => {
  const cook = { role: "kitchen", id: "a", restaurant: "1" } as const;
  assert.ok(can(cook, "prepare", { restaurant: "1" }));
  assert.ok(!can(cook, "prepare", { restaurant: "2" }));
  assert.ok(!can({ ...cook, restaurant: null }, "shop", {}));
  assert.ok(!can(cook, "admin"));
  assert.ok(!can({ role: "client", id: "a" }, "history", { owner: "b" }));
  const rider = { role: "courier", id: "a" } as const;
  assert.ok(can(rider, "take", {}));
  assert.ok(!can(rider, "take", { courier: "b" }));
  assert.ok(!can(rider, "deliver", {}));
});
test("horaires : plage simple, passage de minuit et saisies refusées", () => {
  const at = (h: string) => new Date(`2026-01-01T${h}:00Z`);
  assert.equal(withinHours("", at("03:00")), true);
  assert.equal(withinHours("11:00-22:00", at("11:00")), true);
  assert.equal(withinHours("11:00-22:00", at("22:00")), false);
  assert.equal(withinHours("18:00-02:00", at("01:59")), true);
  assert.equal(withinHours("18:00-02:00", at("02:00")), false);
  assert.equal(withinHours("18:00-02:00", at("12:00")), false);
  assert.equal(parseHours(""), "");
  assert.equal(parseHours("09:00-21:30"), "09:00-21:30");
  for (const bad of ["24:00-10:00", "09:00", "09:00-09:00", "9:00-10:00", null])
    assert.equal(parseHours(bad), null);
});
