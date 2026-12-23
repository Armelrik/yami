import test from "node:test";
import assert from "node:assert/strict";
import { allowed, current, isActive, moves, nextMoves, path } from "./flow";
import { can } from "./access";
const targets = (...args: Parameters<typeof nextMoves>) =>
  nextMoves(...args).map((m) => m.to);
test("le parcours nominal s’enchaîne sans saut", () => {
  path.slice(1).forEach((to, i) => assert.equal(moves[to]?.from, path[i]));
  assert.equal(current([]), "recue");
  assert.equal(current([{ status: "acceptee", at: 1 }]), "acceptee");
});
test("chaque rôle ne voit que ses transitions", () => {
  assert.deepEqual(targets("recue", "kitchen"), ["acceptee", "refusee"]);
  assert.deepEqual(targets("recue", "client"), ["annulee"]);
  assert.deepEqual(targets("acceptee", "client"), []);
  assert.deepEqual(targets("prete", "kitchen"), []);
  assert.deepEqual(targets("prete", "courier"), ["en_route"]);
});
test("les états finaux sont terminaux", () => {
  for (const s of ["livree", "refusee", "annulee"] as const)
    assert.ok(!isActive(s));
  assert.ok(isActive("en_route"));
});
test("un client n’annule que ses commandes", () => {
  const actor = { role: "client", id: "a" } as const;
  assert.ok(can(actor, "cancel", { owner: "a" }));
  assert.ok(!can(actor, "cancel", { owner: "b" }));
});
test("l’administrateur annule une commande en cours, jamais terminée", () => {
  assert.ok(allowed("admin", "en_route", "annulee"));
  assert.ok(!allowed("admin", "livree", "annulee"));
  assert.ok(!allowed("admin", "recue", "livree"));
  assert.ok(!allowed("client", "acceptee", "annulee"));
});
