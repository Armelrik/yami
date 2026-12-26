import test from "node:test";
import assert from "node:assert/strict";
process.env.YAMI_DB = ":memory:";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
test("commission : taux général, taux propre, montant figé et privé", async () => {
  const { commission, getRates, isRate, saveRates } =
    await import("./commissions");
  const { getCatalog, setOpen, saveSettings } = await import("./catalog");
  const { quote, defaults } = await import("./core");
  const { report } = await import("./reports");
  const s = await import("./store");
  assert.deepEqual(await getRates(), { base: 1000, shops: {} });
  assert.equal(await commission("0", 2500), 250);
  await saveRates({ base: 1500, shops: { "1": 1250, "2": 0 } });
  await saveSettings(defaults);
  assert.equal(await commission("0", 2500), 375);
  assert.equal(await commission("1", 1500), 188);
  assert.equal(await commission("2", 9000), 0);
  assert.equal(await commission("nouveau", 1000), 150);
  for (const bad of [-1, 10001, 12.5, "10", null, NaN])
    assert.equal(isRate(bad), false);
  await setOpen("0", true);
  const id = crypto.randomUUID(),
    at = Date.UTC(2026, 2, 10);
  await s.save("client", {
    ...quote({ 0: 1 }, await getCatalog(), [
      () => ({ discount: 1000, freeDelivery: false }),
    ]),
    id,
    restaurantName: "Chez Awa",
    customer: "Test",
    phone: "+22670000001",
    address: "Koulouba · Portail",
    time: Date.now(),
  });
  await s.confirmOrder("client", id);
  await s.advance(id, 1, { status: "livree", at });
  await saveRates({ base: 5000, shops: {} });
  assert.equal((await report(at, at)).total.commission, 375);
  const seen = JSON.stringify([await s.history("client"), await getCatalog()]);
  assert.ok(!seen.includes("commission"));
});
