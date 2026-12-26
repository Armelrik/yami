import assert from "node:assert/strict";
import { test } from "node:test";
import { defaults, missing } from "./core";
test("minimum de commande : compté sur les plats", () => {
  const s = { ...defaults, minimum: 2000 };
  assert.equal(missing({ ...defaults, minimum: 0 }, 100), 0);
  assert.equal(missing(defaults, 1000), 500);
  assert.equal(missing(s, 1300), 700);
  assert.equal(missing(s, 2000), 0);
  assert.equal(missing(s, 5000), 0);
});
