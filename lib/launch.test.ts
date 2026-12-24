import assert from "node:assert/strict";
import { test } from "node:test";
import { defaults, type Dish, type Order, type Restaurant } from "./core";
import { isSample, isTrial, launchSteps } from "./launch";
const shop = (id: string, name: string, enabled = false) =>
  ({ id, name, enabled }) as Restaurant;
const dish = (restaurant: string, available = true) =>
  ({ restaurant, available }) as Dish;
test("la liste d’ouverture se coche avec de vraies données", () => {
  const start = launchSteps({
    restaurants: [shop("1", "Le Maquis", true)],
    dishes: [dish("1")],
    settings: defaults,
    staff: [{ role: "kitchen", restaurant: "1" }],
  });
  assert.equal(start.filter((s) => s.done).length, 0);
  const ready = {
    restaurants: [shop("x", "Chez Test", true)],
    dishes: [dish("x")],
    settings: { ...defaults, editor: "A", phone: "B", email: "C" },
    staff: [
      { role: "kitchen", restaurant: "x" },
      { role: "courier", restaurant: null },
    ],
  };
  assert.ok(launchSteps(ready).every((s) => s.done));
  // Un plat épuisé ou un restaurant sans accès rouvre les étapes concernées.
  const left = launchSteps({
    ...ready,
    restaurants: [...ready.restaurants, shop("y", "Chez Y")],
    dishes: [dish("x", false)],
  }).filter((s) => !s.done);
  assert.equal(left.length, 3);
  assert.match(left[1].detail, /Chez Y/);
});
test("un exemple renommé devient un vrai restaurant", () => {
  assert.ok(isSample(shop("1", "Le Maquis")));
  assert.ok(!isSample(shop("1", "Maquis de Test")));
  const lines = [{ restaurant: "1" }] as Order["lines"];
  assert.ok(isTrial({ lines, restaurantName: "Le Maquis" }));
  assert.ok(!isTrial({ lines, restaurantName: "Maquis de Test" }));
});
