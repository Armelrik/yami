import assert from "node:assert/strict";
import { test } from "node:test";
import { defaults, quote, type Catalog } from "./core";
import { cartKey, parseOptions, startPrice, type Group } from "./options";
const options: Group[] = [
  {
    name: "Taille",
    kind: "one",
    choices: [
      { name: "Moyenne", price: 500 },
      { name: "Grande", price: 1500 },
    ],
  },
  {
    name: "Suppléments",
    kind: "many",
    choices: [
      { name: "Fromage", price: 300 },
      { name: "Piment", price: 0 },
    ],
  },
];
const pizza = {
  id: "p",
  restaurant: "1",
  name: "Pizza",
  price: 3000,
  category: 3,
  image: "",
  description: "",
  available: true,
  options,
};
const catalog: Catalog = {
  restaurants: [],
  dishes: [pizza],
  settings: defaults,
};
test("les choix changent le prix et le libellé", () => {
  // L'ordre des clics ne crée pas une seconde ligne.
  const key = cartKey(pizza, {
    Suppléments: ["Piment", "Fromage"],
    Taille: ["Grande"],
  });
  assert.equal(key, "p|Taille=Grande|Suppléments=Fromage|Suppléments=Piment");
  const bill = quote({ [key]: 2, "p|Taille=Moyenne": 1 }, catalog);
  assert.equal(bill.subtotal, 2 * 4800 + 3500);
  assert.equal(bill.lines[0].name, "Pizza · Grande, Fromage, Piment");
  assert.deepEqual(startPrice(pizza), { price: 3500, varies: true });
});
test("une clé qui ne suit pas la carte est refusée", () => {
  for (const key of [
    "p",
    "p|Taille=Géante",
    "p|Taille=Moyenne|Taille=Grande",
    "p|Suppléments=Fromage",
    "p|Suppléments=Fromage|Taille=Grande",
    "p|Taille=Grande|Suppléments=Fromage|Suppléments=Fromage",
    "p|Taille=Grande|Autre=X",
    "p|Taille=Grande|__proto__=X",
    "p|",
  ])
    assert.throws(() => quote({ [key]: 1 }, catalog), key);
});
test("choix saisis : nettoyés ou refusés", () => {
  assert.deepEqual(parseOptions(options), options);
  assert.deepEqual(parseOptions([]), []);
  const one = (g: object) => [{ ...options[0], ...g }];
  assert.equal(parseOptions(one({ name: " Ta|ille=" }))![0].name, "Ta ille");
  for (const bad of [
    null,
    [null],
    one({ name: "" }),
    one({ kind: "x" }),
    one({ choices: [] }),
    one({ choices: [{ name: "A", price: -5 }] }),
    one({ choices: [{ name: "A", price: 1.5 }] }),
    one({
      choices: [
        { name: "A", price: 0 },
        { name: "a", price: 0 },
      ],
    }),
    [options[0], options[0]],
    Array(6).fill(options[0]),
  ])
    assert.equal(parseOptions(bad), null);
});
