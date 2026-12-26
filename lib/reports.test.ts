import test from "node:test";
import assert from "node:assert/strict";
process.env.YAMI_DB = ":memory:";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
test("comptes : seules les livraisons de la période comptent", async () => {
  const { parseDay, report } = await import("./reports");
  const s = await import("./store");
  const { getCatalog, setOpen } = await import("./catalog");
  const { quote } = await import("./core");
  const { grant, openSession } = await import("./accounts");
  const day = parseDay("2026-03-10")!,
    DAY = 86400000;
  for (const bad of ["2026-02-30", "10/03/2026", "", null])
    assert.equal(parseDay(bad), null);
  await (await import("./commissions")).saveRates({ base: 0, shops: {} });
  await setOpen("0", true);
  await grant("+22660000001", "courier", null);
  const courier = (await openSession("+22660000001")).account;
  const make = async (status: "livree" | "refusee", at: number, off = 0) => {
    const id = crypto.randomUUID();
    await s.save("client", {
      ...quote({ 0: 1 }, await getCatalog(), [
        () => ({ discount: off, freeDelivery: false }),
      ]),
      id,
      restaurantName: "Chez Awa",
      customer: "Test",
      phone: "+22670000001",
      address: "Koulouba · Portail",
      time: Date.now(),
    });
    assert.equal(await s.confirmOrder("client", id), "ok");
    await s.takeDelivery(id, courier.id);
    await s.advance(id, 1, { status, at });
  };
  await make("livree", day);
  await make("livree", day + DAY - 1, 500);
  await make("livree", day + DAY);
  await make("livree", day - 1);
  await make("refusee", day + 5);
  const one = await report(day, day);
  assert.deepEqual(one.total, {
    orders: 2,
    dishes: 5000,
    delivery: 1000,
    service: 200,
    discount: 500,
    commission: 0,
    pay: 1000,
    cash: 5700,
  });
  assert.equal(one.couriers[0].name, "+22660000001");
  assert.equal(one.couriers[0].cash, 5700);
  assert.equal(one.restaurants[0].dishes, 5000);
  assert.equal((await report(day - DAY, day + DAY)).total.orders, 4);
});
