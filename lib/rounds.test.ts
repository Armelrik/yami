import assert from "node:assert/strict";
import { test } from "node:test";
process.env.YAMI_DB = ":memory:";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
test("un livreur ne voit que ses courses et ses remises", async () => {
  const { rounds } = await import("./rounds");
  const { balances, settle } = await import("./settlements");
  const { getCatalog, setOpen } = await import("./catalog");
  const { quote } = await import("./core");
  const { grant, openSession } = await import("./accounts");
  const { getPay, savePay } = await import("./pay");
  const s = await import("./store");
  assert.equal(await getPay(), 500);
  const day = new Date().setUTCHours(0, 0, 0, 0),
    DAY = 86400000;
  await setOpen("0", true);
  const rider = async (phone: string) => {
    await grant(phone, "courier", null);
    return (await openSession(phone)).account.id;
  };
  const a = await rider("+22660000001"),
    b = await rider("+22660000002");
  const run = async (
    courier: string,
    at: number,
    status: "livree" | "annulee" = "livree",
  ) => {
    const id = crypto.randomUUID();
    await s.save("client", {
      ...quote({ 0: 1 }, await getCatalog()),
      id,
      restaurantName: "Chez Awa",
      customer: "Cliente Secrète",
      phone: "+22670999999",
      address: "Koulouba · Portail bleu",
      time: Date.now(),
    });
    await s.confirmOrder("client", id);
    await s.takeDelivery(id, courier);
    await s.advance(id, 1, { status, at });
  };
  await run(a, day);
  // Un nouveau montant ne change pas les courses déjà prises.
  await savePay(700);
  await run(a, day + DAY - 1);
  await run(a, day - DAY);
  await run(a, day, "annulee");
  await run(b, day);
  const pay = {
    id: crypto.randomUUID(),
    kind: "courier" as const,
    target: a,
    amount: 5000,
    note: "Note interne",
    author: "admin",
  };
  assert.ok(await settle(pay));
  const mine = await rounds(a, day, day);
  assert.deepEqual(
    mine.runs.map((r) => [r.restaurant, r.total, r.pay, r.at]),
    [
      ["Chez Awa", 3100, 700, day + DAY - 1],
      ["Chez Awa", 3100, 500, day],
    ],
  );
  // Le solde est celui que voit l'administrateur.
  assert.deepEqual(
    [mine.cash, mine.kept, mine.due, mine.paid],
    [9300, 1900, 7400, 5000],
  );
  const same = (await balances()).find((x) => x.id === a)!;
  assert.deepEqual([same.due, same.settled], [mine.due, mine.paid]);
  const text = JSON.stringify(mine);
  for (const secret of ["Secrète", "70999999", "Koulouba", "interne"])
    assert.ok(!text.includes(secret), secret);
  const other = await rounds(b, day, day);
  assert.deepEqual([other.runs.length, other.due, other.paid], [1, 2400, 0]);
  // Un administrateur qui livre lui-même ne gagne rien.
  await grant("+22660000003", "admin", null);
  const boss = (await openSession("+22660000003")).account.id;
  await run(boss, day);
  assert.equal((await rounds(boss, day, day)).kept, 0);
});
