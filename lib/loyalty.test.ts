import assert from "node:assert/strict";
import { test } from "node:test";
process.env.YAMI_DB = ":memory:";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
test("fidélité : arrêtée, puis un avantage toutes les deux livraisons", async () => {
  const l = await import("./loyalty");
  const s = await import("./store");
  const { getCatalog, setOpen } = await import("./catalog");
  const { benefit, quote } = await import("./core");
  const { query } = await import("./db");
  await setOpen("0", true);
  const catalog = await getCatalog();
  let clock = 1000;
  const order = async (owner: string, end: string, loyalty?: true) => {
    const id = crypto.randomUUID();
    await s.save(owner, {
      ...quote({ 0: 1 }, catalog),
      id,
      loyalty,
      restaurantName: "Chez Awa",
      customer: "Test",
      phone: "+22670000009",
      address: "Koulouba · Portail",
      time: Date.now(),
    });
    const result = await s.confirmOrder(owner, id);
    if (result !== "ok") return result;
    await query("UPDATE orders SET confirmed=$1 WHERE id=$2", [++clock, id]);
    if (end) await s.advance(id, 1, { status: end as "livree", at: ++clock });
    return id;
  };
  await order("a", "livree");
  assert.equal(await l.progress("a"), null);
  // Une commande d'avant l'activation ne compte pas.
  await l.saveLoyalty({ every: 2, kind: "delivery", value: 0 }, clock);
  assert.equal((await l.progress("a"))!.done, 0);
  assert.equal(await order("a", "", true), "loyalty");
  await order("a", "livree");
  await order("a", "refusee");
  await order("b", "livree");
  assert.deepEqual(
    [(await l.progress("a"))!.done, (await l.progress("a"))!.ready],
    [1, false],
  );
  await order("a", "livree");
  assert.ok((await l.progress("a"))!.ready);
  assert.ok(!(await l.progress("b"))!.ready);
  // Annulée, la commande rend l'avantage ; confirmée, elle le consomme.
  await order("a", "annulee", true);
  assert.ok((await l.progress("a"))!.ready);
  await order("a", "", true);
  assert.equal((await l.progress("a"))!.done, 0);
  assert.equal(await order("a", "", true), "loyalty");
  assert.equal(await l.countRewards(), 1);
  // Changer le nombre garde le départ ; une remise en route repart de zéro.
  await l.saveLoyalty({ every: 1, kind: "amount", value: 300 }, 9000);
  assert.ok((await l.progress("b"))!.ready);
  await l.saveLoyalty({ every: 0, kind: "delivery", value: 0 }, 9000);
  await l.saveLoyalty({ every: 1, kind: "delivery", value: 0 }, 9000);
  assert.equal((await l.progress("b"))!.done, 0);
  const bill = quote({ 0: 1 }, catalog, [
    benefit({ kind: "delivery", value: 0 }),
  ]);
  assert.equal(bill.total, bill.subtotal + bill.service);
});
