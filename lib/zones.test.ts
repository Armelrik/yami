import assert from "node:assert/strict";
import { test } from "node:test";
import { benefit, defaults, deliveryFee, feeRange, quote } from "./core";
test("frais de livraison : prix propre du quartier, sinon frais généraux", () => {
  const settings = {
    ...defaults,
    fees: { Dassasgho: 1000, "Ouaga 2000": 0, Retiré: 9000 },
  };
  assert.equal(deliveryFee(settings), 500);
  assert.equal(deliveryFee(settings, "Koulouba"), 500);
  assert.equal(deliveryFee(settings, "Dassasgho"), 1000);
  assert.equal(deliveryFee(settings, "Ouaga 2000"), 0);
  assert.equal(deliveryFee(settings, "constructor"), 500);
  assert.deepEqual(feeRange(settings), [0, 1000]);
  assert.deepEqual(feeRange(defaults), [500, 500]);
  const catalog = {
    restaurants: [],
    dishes: [
      {
        id: "a",
        restaurant: "0",
        name: "Riz",
        price: 2000,
        category: 0,
        image: "",
        description: "",
        options: [],
        available: true,
      },
    ],
    settings,
  };
  assert.equal(quote({ a: 1 }, catalog, [], "Dassasgho").total, 3100);
  assert.equal(quote({ a: 1 }, catalog).total, 2600);
  const free = benefit({ kind: "delivery", value: 0 });
  assert.equal(quote({ a: 1 }, catalog, [free], "Dassasgho").total, 2100);
  assert.equal(quote({}, catalog, [], "Dassasgho").total, 0);
});
