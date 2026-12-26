import assert from "node:assert/strict";
import { test } from "node:test";
process.env.YAMI_DB = ":memory:";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
test("deux demandes au même instant ne comptent qu’une fois", async () => {
  const s = await import("./store");
  const l = await import("./loyalty");
  const { balances, settle, cancelSettlement } = await import("./settlements");
  const { getCatalog, setOpen } = await import("./catalog");
  const { quote } = await import("./core");
  await setOpen("0", true);
  await l.saveLoyalty({ every: 1, kind: "delivery", value: 0 }, 0);
  const catalog = await getCatalog();
  const draft = async (loyalty?: true) => {
    const id = crypto.randomUUID();
    await s.save("client", {
      ...quote({ 0: 1 }, catalog),
      id,
      loyalty,
      restaurantName: "Chez Awa",
      customer: "Test",
      phone: "+22670000009",
      address: "Koulouba · Portail",
      time: Date.now(),
    });
    return id;
  };
  const first = await draft();
  // La même confirmation envoyée deux fois réussit deux fois.
  assert.deepEqual(
    await Promise.all([1, 2].map(() => s.confirmOrder("client", first))),
    ["ok", "ok"],
  );
  await s.advance(first, 1, { status: "livree", at: Date.now() });
  const tabs = [await draft(true), await draft(true)];
  const results = await Promise.all(
    tabs.map((id) => s.confirmOrder("client", id)),
  );
  assert.deepEqual(results.sort(), ["loyalty", "ok"]);
  const due = (await balances())[0].due;
  const pay = (amount: number, id: string = crypto.randomUUID()) =>
    settle({
      id,
      kind: "restaurant",
      target: "0",
      amount,
      note: "",
      author: "admin",
    });
  assert.deepEqual((await Promise.all([pay(due), pay(due)])).sort(), [
    false,
    true,
  ]);
  assert.equal((await balances())[0].settled, due);
  // Une remise annulée libère le solde sans bloquer la suivante.
  const id = crypto.randomUUID();
  assert.ok(!(await pay(1, id)));
  const { listSettlements } = await import("./settlements");
  await cancelSettlement((await listSettlements())[0].id);
  assert.ok((await Promise.all([pay(100), pay(200)])).every(Boolean));
  assert.equal((await balances())[0].settled, 300);
});
