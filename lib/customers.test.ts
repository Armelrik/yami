import assert from "node:assert/strict";
import { test } from "node:test";
process.env.YAMI_DB = ":memory:";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
test("clients : regroupés par numéro, sans dépasser la durée de garde", async () => {
  const { customers } = await import("./customers");
  const s = await import("./store");
  const { getCatalog, setOpen } = await import("./catalog");
  const { quote } = await import("./core");
  const { query } = await import("./db");
  await setOpen("0", true);
  const bill = quote({ 0: 1 }, await getCatalog());
  const now = Date.now();
  let clock = now;
  const order = async (phone: string, customer: string, end?: string) => {
    const id = crypto.randomUUID();
    await s.save(phone, {
      ...bill,
      id,
      restaurantName: "Chez Awa",
      customer,
      phone,
      address: "Koulouba · Portail bleu",
      time: now,
    });
    assert.equal(await s.confirmOrder(phone, id), "ok");
    await query("UPDATE orders SET confirmed=$1 WHERE id=$2", [++clock, id]);
    if (end) await s.advance(id, 1, { status: end as "livree", at: ++clock });
    return id;
  };
  await order("+22670000001", "Awa", "livree");
  await order("+22670000001", "Awa", "annulee");
  await order("+22670000001", "Awa K.", "livree");
  const old = await order("+22670000002", "Issa", "livree");
  await order("+22670000003", "Paul");
  const list = await customers(now);
  assert.deepEqual(
    list.map((c) => [c.name, c.delivered, c.failed, c.spent]),
    [
      ["Paul", 0, 0, 0],
      ["Issa", 1, 0, bill.total],
      ["Awa K.", 2, 1, 2 * bill.total],
    ],
  );
  assert.equal(list[2].area, "Koulouba");
  assert.ok(!JSON.stringify(list).includes("Portail"));
  // Passé 90 jours, la personne disparaît, effacement passé ou non.
  await query("UPDATE orders SET created=$1 WHERE id=$2", [
    now - 91 * 86400000,
    old,
  ]);
  assert.equal((await customers(now)).length, 2);
  await s.purge(now);
  assert.equal((await customers(now)).length, 2);
});
