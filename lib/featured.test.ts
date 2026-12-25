import assert from "node:assert/strict";
import test from "node:test";
import type { Dish, Restaurant } from "./core";
import { featuredDishes, parseFeatured } from "./featured";
const dish = (id: string, restaurant = "a", available = true) =>
  ({ id, restaurant, available }) as Dish;
const shops = (a: boolean, b: boolean) =>
  [
    { id: "a", open: a },
    { id: "b", open: b },
  ] as Restaurant[];
const dishes = [dish("1"), dish("2"), dish("3", "b"), dish("4", "a", false)];
const ids = (featured: string[], restaurants: Restaurant[]) =>
  featuredDishes({ featured, dishes, restaurants }).map((d) => d.id);
test("à la une : ordre choisi, sans plat épuisé, fermé ou retiré", () => {
  assert.deepEqual(ids(["3", "9", "4", "1"], shops(true, true)), ["3", "1"]);
  assert.deepEqual(ids(["3", "1"], shops(true, false)), ["1"]);
  assert.deepEqual(ids(["3"], shops(true, false)), []);
  assert.deepEqual(ids(["3", "4"], shops(false, false)), ["3", "4"]);
  assert.deepEqual(ids([], shops(true, true)), []);
});
test("à la une : choix refusé s’il est trop long, double ou inconnu", () => {
  assert.deepEqual(parseFeatured(["2", "1"], dishes), ["2", "1"]);
  assert.deepEqual(parseFeatured([], dishes), []);
  for (const bad of [null, "1", ["1", "1"], ["9"], [1], Array(7).fill("1")])
    assert.equal(parseFeatured(bad, dishes), null);
});
