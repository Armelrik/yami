import test from "node:test";
import assert from "node:assert/strict";
process.env.YAMI_DB = ":memory:";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
const load = async () => ({
  ...(await import("./accounts")),
  ...(await import("./store")),
  ...(await import("./db")),
  ...(await import("./core")),
});
const phone = "+22670000000",
  MIN = 60000;
test("numéros burkinabè", async () => {
  const { parsePhone } = await load();
  for (const s of ["70 00 00 00", "+226 70000000", "0022670000000"])
    assert.equal(parsePhone(s), phone);
  for (const s of ["7000000", "+33612345678", "", null, "7000000a"])
    assert.equal(parsePhone(s), null);
});
test("code à usage unique, limité en essais et en envois", async () => {
  const { createCode, checkCode } = await load();
  const wrong = (c: string) => (c === "000000" ? "000001" : "000000");
  let t = 1e12,
    code = (await createCode(phone, t))!;
  assert.equal(await createCode(phone, t + 1000), null);
  assert.ok(!(await checkCode(phone, wrong(code), t)));
  assert.ok(await checkCode(phone, code, t));
  assert.ok(!(await checkCode(phone, code, t)));
  code = (await createCode(phone, (t += MIN)))!;
  for (let i = 0; i < 5; i++) await checkCode(phone, wrong(code), t);
  assert.ok(!(await checkCode(phone, code, t)));
  code = (await createCode(phone, (t += MIN)))!;
  assert.ok(!(await checkCode(phone, code, t + 5 * MIN)));
  for (let i = 0; i < 2; i++) assert.ok(await createCode(phone, (t += MIN)));
  assert.equal(await createCode(phone, (t += MIN)), null);
  assert.ok(await createCode(phone, t + 60 * MIN));
});
test("session révocable et expirante", async () => {
  const { openSession, readSession, closeSession } = await load();
  const { account, token } = await openSession(phone);
  assert.equal(account.role, "client");
  assert.equal((await readSession(token))?.id, account.id);
  assert.equal(await readSession(token, Date.now() + 31 * 1440 * MIN), null);
  await closeSession(token);
  assert.equal(await readSession(token), null);
});
test("le personnel ne voit que le nécessaire", async () => {
  const s = await load();
  const make = async (p: string, role: string, restaurant: number | null) => {
    const { account } = await s.openSession("+226" + p);
    await s.query("UPDATE accounts SET role=$1,restaurant=$2 WHERE id=$3", [
      role,
      restaurant,
      account.id,
    ]);
    return { ...account, role, restaurant } as typeof account;
  };
  const client = await make("60000000", "client", null),
    awa = await make("60000001", "kitchen", 0),
    maquis = await make("60000002", "kitchen", 1),
    c1 = await make("60000003", "courier", null),
    c2 = await make("60000004", "courier", null);
  const order = async (owner: string) => {
    const id = crypto.randomUUID();
    await s.save(owner, {
      ...s.quote({ 0: 1 }),
      id,
      address: "Koulouba · Portail bleu",
      time: Date.now(),
    });
    assert.ok(await s.confirmOrder(owner, id));
    return id;
  };
  const id = await order(client.id);
  await order("invite");
  const [seen, ...others] = await s.staffQueue(awa);
  assert.equal(seen.id, id);
  assert.equal(others.length, 0);
  assert.ok(!("address" in seen) && !("phone" in seen));
  assert.equal((await s.staffQueue(maquis)).length, 0);
  assert.equal((await s.staffQueue(client)).length, 0);
  assert.equal((await s.staffQueue(c1)).length, 0);
  await s.advance(id, 1, { status: "acceptee", at: 1 });
  await s.advance(id, 2, { status: "prete", at: 2 });
  assert.equal((await s.staffQueue(awa)).length, 0);
  const [open] = await s.staffQueue(c1);
  assert.equal(open.address, "Koulouba");
  assert.equal(open.phone, undefined);
  assert.ok(await s.takeDelivery(id, c1.id));
  assert.ok(await s.takeDelivery(id, c1.id));
  assert.ok(!(await s.takeDelivery(id, c2.id)));
  const [mine] = await s.staffQueue(c1);
  assert.equal(mine.address, "Koulouba · Portail bleu");
  assert.equal(mine.phone, client.phone);
  assert.equal(mine.events.length, 2);
  assert.equal((await s.staffQueue(c2)).length, 0);
});
