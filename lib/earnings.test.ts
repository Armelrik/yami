import assert from "node:assert/strict";
import { test } from "node:test";
process.env.YAMI_DB = ":memory:";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
test("un restaurant ne voit que ses propres chiffres", async () => {
  const { earnings } = await import("./earnings");
  const { balances, settle } = await import("./settlements");
  const { saveRates } = await import("./commissions");
  const { getCatalog, setOpen } = await import("./catalog");
  const { quote } = await import("./core");
  const s = await import("./store");
  const day = new Date().setUTCHours(0, 0, 0, 0),
    DAY = 86400000;
  await saveRates({ base: 1000, shops: { 1: 2000 } });
  const sell = async (dish: string, shop: string, name: string, at: number) => {
    await setOpen(shop, true);
    const id = crypto.randomUUID();
    await s.save("client", {
      ...quote({ [dish]: 1 }, await getCatalog()),
      id,
      restaurantName: name,
      customer: "Cliente Secrète",
      phone: "+22670000001",
      address: "Koulouba · Portail",
      time: Date.now(),
    });
    await s.confirmOrder("client", id);
    await s.advance(id, 1, { status: "livree", at });
  };
  await sell("0", "0", "Chez Awa", day);
  await sell("0", "0", "Chez Awa", day - 40 * DAY);
  await sell("1", "1", "Le Maquis", day);
  const pay = {
    id: crypto.randomUUID(),
    kind: "restaurant" as const,
    target: "0",
    amount: 1000,
    note: "Note interne",
    author: "admin",
  };
  assert.ok(await settle(pay));
  assert.ok(
    await settle({ ...pay, id: crypto.randomUUID(), target: "1", amount: 7 }),
  );
  const awa = await earnings("0", day, day);
  assert.deepEqual(
    [awa.orders, awa.dishes, awa.commission, awa.rate],
    [1, 2500, 250, 1000],
  );
  // Le solde porte sur tout, comme celui que voit l'administrateur.
  assert.deepEqual([awa.due, awa.paid, awa.payments.length], [4500, 1000, 1]);
  const same = (await balances()).find((b) => b.id === "0")!;
  assert.deepEqual([same.due, same.settled], [awa.due, awa.paid]);
  assert.equal(awa.stats.dishes.length, 1);
  const text = JSON.stringify(awa);
  for (const secret of ["Maquis", "Poulet bicyclette", "Secrète", "interne"])
    assert.ok(!text.includes(secret), secret);
  assert.equal((await earnings("1", day, day)).rate, 2000);
  assert.equal((await earnings("2", day, day)).due, 0);
});
