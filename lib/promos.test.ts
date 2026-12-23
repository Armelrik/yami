import test from "node:test";
import assert from "node:assert/strict";
process.env.YAMI_DB = ":memory:";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
const load = async () => ({
  ...(await import("./promos")),
  ...(await import("./reviews")),
  ...(await import("./store")),
  ...(await import("./catalog")),
  ...(await import("./core")),
});
type Kind = "percent" | "amount" | "delivery";
const code = (code: string, kind: Kind, value: number, more = {}) => ({
  code,
  kind,
  value,
  minimum: 0,
  limit: null as number | null,
  expires: null as number | null,
  ...more,
});
async function order(phone: string, promo?: string) {
  const { save, quote, getCatalog, setOpen } = await load();
  await setOpen("0", true);
  const id = crypto.randomUUID();
  await save("client", {
    ...quote({ 0: 1 }, await getCatalog()),
    id,
    restaurantName: "Chez Awa",
    customer: "Test",
    phone,
    address: "Koulouba · Portail",
    time: Date.now(),
    promo,
  });
  return id;
}
test("calcul des avantages", async () => {
  const { benefit, parseCode } = await load();
  const off = (kind: Kind, value: number, n: number) =>
    benefit({ kind, value })(n);
  assert.equal(off("percent", 15, 1990).discount, 295);
  assert.equal(off("percent", 100, 2500).discount, 2500);
  assert.equal(off("amount", 500, 2500).discount, 500);
  assert.deepEqual(off("delivery", 0, 2500), {
    freeDelivery: true,
    discount: 0,
  });
  assert.equal(parseCode(" yami20 "), "YAMI20");
  for (const bad of ["AB", "A B C", "É20", 12, null])
    assert.equal(parseCode(bad), null);
});
test("refus : inconnu, arrêté, expiré, minimum", async () => {
  const { createPromo, checkPromo, setPromo } = await load();
  const says = async (c: string) => checkPromo(c, "+22670000001", 1000);
  await createPromo(code("VIEUX", "amount", 100, { expires: 1 }));
  await createPromo(code("GROS", "amount", 100, { minimum: 1500 }));
  await createPromo(code("STOP", "amount", 100));
  assert.equal(typeof (await says("STOP")), "function");
  await setPromo("STOP", false);
  assert.equal(await createPromo(code("STOP", "amount", 900)), false);
  for (const [c, words] of [
    ["RIEN", /valable/],
    ["STOP", /valable/],
    ["VIEUX", /expiré/],
    ["GROS", /minimum/],
  ] as const)
    assert.match(String(await says(c)), words);
});
test("une fois par numéro, limite jamais dépassée, code rendu", async () => {
  const { createPromo, confirmOrder, advance, listPromos } = await load();
  await createPromo(code("DEUX", "amount", 100, { limit: 2 }));
  const used = async () =>
    (await listPromos()).find((p) => p.code === "DEUX")!.used;
  const a = await order("+22670000001", "DEUX"),
    again = await order("+22670000001", "DEUX");
  assert.equal(await confirmOrder("client", a), "ok");
  assert.equal(await confirmOrder("client", a), "ok");
  assert.equal(await confirmOrder("client", again), "promo");
  assert.equal(await confirmOrder("autre", again), "expired");
  const rest = await Promise.all(
    [2, 3, 4, 5].map((n) => order("+2267000000" + n, "DEUX")),
  );
  const results = await Promise.all(rest.map((o) => confirmOrder("client", o)));
  assert.ok(results.filter((r) => r === "ok").length <= 1);
  assert.ok((await used()) <= 2);
  const before = await used();
  await advance(a, 1, { status: "refusee", at: Date.now() });
  assert.equal(await used(), before - 1);
  assert.equal(await confirmOrder("client", again), "ok");
});
test("un devis refusé rend le code", async () => {
  const { createPromo, confirmOrder, setOpen, listPromos } = await load();
  await createPromo(code("RENDU", "amount", 100));
  const id = await order("+22670000009", "RENDU");
  await setOpen("0", false);
  assert.equal(await confirmOrder("client", id), "expired");
  assert.equal((await listPromos()).find((p) => p.code === "RENDU")!.used, 0);
});
test("avis : un par commande, commentaire masquable, moyenne", async () => {
  const { addReview, publicReviews, hideReview, getCatalog, history } =
    await load();
  const { confirmOrder } = await load();
  const a = await order("+22670000011"),
    b = await order("+22670000012");
  await confirmOrder("client", a);
  assert.equal(await addReview(a, "0", 5, "Parfait"), true);
  assert.equal(await addReview(a, "0", 1, "Encore"), false);
  await addReview(b, "0", 2, "");
  assert.equal((await publicReviews("0")).length, 1);
  await hideReview(a, true);
  assert.equal((await publicReviews("0")).length, 0);
  const shop = (await getCatalog()).restaurants.find((r) => r.id === "0")!;
  assert.deepEqual([shop.rating, shop.reviews], [3.5, 2]);
  assert.equal((await history("client")).find((o) => o.id === a)!.rating, 5);
});
