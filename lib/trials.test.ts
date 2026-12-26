import assert from "node:assert/strict";
import { test } from "node:test";
process.env.YAMI_DB = ":memory:";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
test("effacer les essais laisse les vraies commandes et leurs comptes", async () => {
  const { countTrials, eraseTrials } = await import("./trials");
  const { balances, listSettlements, settle } = await import("./settlements");
  const { getCatalog, setOpen } = await import("./catalog");
  const { quote } = await import("./core");
  const { grant, openSession } = await import("./accounts");
  const { query } = await import("./db");
  const s = await import("./store");
  await (await import("./commissions")).saveRates({ base: 0, shops: {} });
  await setOpen("0", true);
  await (await import("./pay")).savePay(0);
  const rider = async (phone: string) => {
    await grant(phone, "courier", null);
    return (await openSession(phone)).account.id;
  };
  const tester = await rider("+22660000001"),
    both = await rider("+22660000002");
  const make = async (name: string, courier: string) => {
    const id = crypto.randomUUID();
    await s.save("client", {
      ...quote({ 0: 1 }, await getCatalog()),
      id,
      restaurantName: name,
      customer: "Test",
      phone: "+22670000001",
      address: "Koulouba · Portail",
      time: Date.now(),
    });
    await s.confirmOrder("client", id);
    await s.takeDelivery(id, courier);
    await s.advance(id, 1, { status: "livree", at: Date.now() });
    return id;
  };
  const pay = (
    kind: "courier" | "restaurant",
    target: string,
    amount: number,
  ) =>
    settle({
      id: crypto.randomUUID(),
      kind,
      target,
      amount,
      note: "",
      author: "admin",
    });
  assert.deepEqual(await eraseTrials(), { erased: 0, check: 0 });
  await make("Chez Awa", tester);
  await make("Chez Awa", both);
  // Le même restaurant, une fois renommé, reçoit une vraie commande.
  const real = await make("Awa Grill", both);
  assert.ok(await pay("courier", tester, 3000));
  assert.ok(await pay("courier", both, 6000));
  assert.ok(await pay("restaurant", "0", 2000));
  assert.equal(await countTrials(), 2);
  // Le second livreur a remis plus que sa seule vraie course : à vérifier.
  assert.deepEqual(await eraseTrials(), { erased: 2, check: 1 });
  assert.equal(await countTrials(), 0);
  assert.deepEqual(
    (await s.history("client")).map((o) => o.id),
    [real],
  );
  for (const table of ["order_events", "deliveries"])
    assert.equal((await query(`SELECT 1 FROM ${table}`)).length, 1, table);
  const cancelled = (await listSettlements()).filter((x) => x.cancelled);
  assert.deepEqual(
    cancelled.map((x) => x.amount),
    [3000],
  );
  const shop = (await balances()).find((b) => b.kind === "restaurant")!;
  assert.deepEqual([shop.due, shop.settled], [2500, 2000]);
});
