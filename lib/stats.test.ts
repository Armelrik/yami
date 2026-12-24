import assert from "node:assert/strict";
import { test } from "node:test";
process.env.YAMI_DB = ":memory:";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
test("statistiques : plats, heures et préparation de la période", async () => {
  const { stats } = await import("./stats");
  const { getCatalog, setOpen } = await import("./catalog");
  const { quote } = await import("./core");
  const { query } = await import("./db");
  const s = await import("./store");
  const day = Date.parse("2026-03-10T00:00:00Z"),
    HOUR = 3600000,
    MIN = 60000;
  await setOpen("7", true);
  const make = async (
    cart: Record<string, number>,
    at: number,
    steps: ["acceptee" | "prete" | "refusee", number][],
  ) => {
    const id = crypto.randomUUID();
    await s.save("client", {
      ...quote(cart, await getCatalog()),
      id,
      restaurantName: "Pizza Karité",
      customer: "Test",
      phone: "+22670000001",
      address: "Koulouba · Portail",
      time: Date.now(),
    });
    assert.equal(await s.confirmOrder("client", id), "ok");
    await query("UPDATE orders SET confirmed=$1 WHERE id=$2", [at, id]);
    for (const [i, [status, min]] of steps.entries())
      await s.advance(id, i + 1, { status, at: at + min * MIN });
  };
  // Deux tailles du même plat s'additionnent.
  await make(
    { "30|Taille=Grande": 2, "30|Taille=Moyenne": 1, "33|Taille=Moyenne": 1 },
    day + 12 * HOUR,
    [
      ["acceptee", 2],
      ["prete", 22],
    ],
  );
  await make({ "33|Taille=Moyenne": 1 }, day + 24 * HOUR - 1, [
    ["acceptee", 1],
    ["prete", 41],
  ]);
  await make({ "30|Taille=Moyenne": 9 }, day + 12 * HOUR, [["refusee", 1]]);
  await make({ "30|Taille=Moyenne": 9 }, day + 24 * HOUR, []);
  const r = await stats(day, day);
  assert.deepEqual([r.orders, r.lost], [2, 1]);
  assert.deepEqual([r.hours[12], r.hours[23]], [1, 1]);
  assert.equal(
    r.hours.reduce((a, b) => a + b),
    2,
  );
  const restaurant = "Pizza Karité";
  assert.deepEqual(r.dishes, [
    { name: "Pizza margherita", restaurant, count: 3, sum: 13500 },
    { name: "Pizza thon", restaurant, count: 2, sum: 9000 },
  ]);
  assert.deepEqual(r.shops, [{ name: restaurant, orders: 2, minutes: 30 }]);
});
