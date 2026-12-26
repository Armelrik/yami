import assert from "node:assert/strict";
import { test } from "node:test";
import { defaults, missing } from "./core";
test("minimum de commande : aucun par défaut, compté sur les plats", () => {
  const s = { ...defaults, minimum: 2000 };
  assert.equal(missing(defaults, 100), 0);
  assert.equal(missing(s, 1300), 700);
  assert.equal(missing(s, 2000), 0);
  assert.equal(missing(s, 5000), 0);
});
