import test from "node:test";
import assert from "node:assert/strict";
process.env.YAMI_DB = ":memory:";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
test("soldes : remises, versements, doublons, excès et annulation", async () => {
  const { balances, settle, cancelSettlement, listSettlements } =
    await import("./settlements");
  const { saveRates } = await import("./commissions");
  const { getCatalog, setOpen } = await import("./catalog");
  const { quote } = await import("./core");
  const { grant, openSession } = await import("./accounts");
  const { query } = await import("./db");
  const s = await import("./store");
  await setOpen("0", true);
  await (await import("./pay")).savePay(0);
  await saveRates({ base: 1000, shops: {} });
  await grant("+22660000001", "courier", null);
  const courier = (await openSession("+22660000001")).account.id;
  const make = async (status: "livree" | "annulee") => {
    const id = crypto.randomUUID();
    await s.save("client", {
      ...quote({ 0: 1 }, await getCatalog()),
      id,
      restaurantName: "Chez Awa",
      customer: "Test",
      phone: "+22670000001",
      address: "Koulouba · Portail",
      time: Date.now(),
    });
    await s.confirmOrder("client", id);
    await s.takeDelivery(id, courier);
    await s.advance(id, 1, { status, at: Date.now() });
    return id;
  };
  const old = await make("livree");
  await make("livree");
  await make("annulee");
  await query("UPDATE orders SET total=NULL,dishes=NULL WHERE id=$1", [old]);
  const left = async (kind: string) => {
    const b = (await balances()).find((x) => x.kind === kind)!;
    return b.due - b.settled;
  };
  assert.equal(await left("courier"), 6200);
  assert.equal(await left("restaurant"), 4500);
  const move = {
    id: crypto.randomUUID(),
    kind: "courier" as const,
    target: courier,
    amount: 6000,
    note: "",
    author: "admin",
  };
  assert.equal(await settle(move), true);
  assert.equal(await settle(move), true);
  assert.equal(await left("courier"), 200);
  assert.equal(await left("restaurant"), 4500);
  const more = { ...move, id: crypto.randomUUID(), amount: 201 };
  assert.equal(await settle(more), false);
  assert.equal(await settle({ ...more, target: "inconnu" }), false);
  await cancelSettlement(move.id);
  assert.equal(await left("courier"), 6200);
  const [seen] = await listSettlements();
  assert.deepEqual([seen.name, seen.cancelled], ["+22660000001", true]);
});
