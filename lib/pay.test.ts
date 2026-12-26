import assert from "node:assert/strict";
import { test } from "node:test";
process.env.YAMI_DB = ":memory:";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
test("paie par quartier : figée à la prise, visible du seul livreur", async () => {
  const p = await import("./pay");
  const s = await import("./store");
  const { getCatalog, setOpen } = await import("./catalog");
  const { quote } = await import("./core");
  const { grant, openSession } = await import("./accounts");
  await setOpen("0", true);
  await grant("+22660000001", "courier", null);
  const courier = (await openSession("+22660000001")).account.id;
  await p.saveZonePay("Dassasgho", 800);
  const order = async (zone: string) => {
    const id = crypto.randomUUID();
    await s.save("client", {
      ...quote({ 0: 1 }, await getCatalog(), [], zone),
      id,
      restaurantName: "Chez Awa",
      customer: "Test",
      phone: "+22670000009",
      address: zone + " · Portail",
      time: Date.now(),
    });
    await s.confirmOrder("client", id);
    return id;
  };
  const far = await order("Dassasgho"),
    near = await order("Koulouba");
  const kitchen = await s.staffQueue({
    role: "kitchen",
    id: "k",
    phone: "",
    restaurant: "0",
  });
  for (const id of [far, near])
    await s.advance(id, 1, { status: "prete", at: Date.now() });
  const gains = async () =>
    Object.fromEntries(
      (
        await s.staffQueue({
          role: "courier",
          id: courier,
          phone: "",
          restaurant: null,
        })
      ).map((o) => [o.id, o.pay]),
    );
  assert.deepEqual(await gains(), { [far]: 800, [near]: 500 });
  assert.ok(await s.takeDelivery(far, courier));
  // Un changement vaut pour les courses suivantes, pas pour celle déjà prise.
  await p.saveZonePay("Dassasgho", 900);
  await p.saveZonePay("Koulouba", 0);
  assert.deepEqual(await gains(), { [far]: 800, [near]: 0 });
  await p.saveZonePay("Koulouba");
  assert.deepEqual(await gains(), { [far]: 800, [near]: 500 });
  // Ni le public, ni le client, ni le restaurant ne reçoivent ces montants.
  const seen = JSON.stringify([
    await getCatalog(),
    await s.history("client"),
    kitchen,
  ]);
  assert.ok(kitchen.length === 2 && !seen.includes('"pay"'));
});
