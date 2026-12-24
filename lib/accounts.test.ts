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
  ...(await import("./catalog")),
});
const phone = "+22670000000",
  MIN = 60000;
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
test("mots de passe et installation unique", async () => {
  const s = await load();
  process.env.SETUP_TOKEN = "jeton";
  assert.ok(await s.needsSetup());
  assert.ok(s.setupMatches("jeton") && !s.setupMatches("autre"));
  await s.grant("+22675000000", "admin", null, "motdepasse-long");
  assert.ok(!(await s.needsSetup()));
  assert.ok(await s.checkPassword("+22675000000", "motdepasse-long"));
  assert.ok(!(await s.checkPassword("+22675000000", "motdepasse-lonG")));
  assert.ok(!(await s.checkPassword("+22679999999", "")));
  const { account, token } = await s.openSession("+22675000000");
  await s.revoke(account.id);
  assert.equal(await s.readSession(token), null);
  assert.ok(!(await s.checkPassword("+22675000000", "motdepasse-long")));
});
test("limiteur par période", async () => {
  const { underLimit } = await load();
  assert.ok(await underLimit("x", 2, 1, 0));
  assert.ok(await underLimit("x", 2, 1, 1));
  assert.ok(!(await underLimit("x", 2, 1, 2)));
  assert.ok(await underLimit("x", 2, 1, MIN));
});
test("le personnel ne voit que le nécessaire", async () => {
  const s = await load();
  const make = async (
    p: string,
    role: "kitchen" | "courier" | "admin",
    shop: string | null = null,
  ) => {
    await s.grant("+226" + p, role, shop);
    return (await s.openSession("+226" + p)).account;
  };
  const awa = await make("60000001", "kitchen", "0"),
    maquis = await make("60000002", "kitchen", "1"),
    c1 = await make("60000003", "courier"),
    c2 = await make("60000004", "courier"),
    admin = await make("60000005", "admin");
  const catalog = await s.getCatalog(),
    id = crypto.randomUUID();
  await s.save("invite", {
    ...s.quote({ 0: 1 }, catalog),
    id,
    restaurantName: "Chez Awa",
    customer: "Test",
    phone,
    address: "Koulouba · Portail bleu",
    note: "Sans piment",
    time: Date.now(),
  });
  assert.equal(await s.confirmOrder("invite", id), "expired");
  await s.setOpen("0", true);
  assert.equal(await s.confirmOrder("autre", id), "expired");
  assert.equal(await s.confirmOrder("invite", id), "ok");
  const [seen] = await s.staffQueue(awa);
  assert.equal(seen.address, "Koulouba");
  assert.equal(seen.phone, phone);
  assert.equal(seen.note, "Sans piment");
  assert.equal((await s.staffQueue(maquis)).length, 0);
  assert.equal((await s.staffQueue(c1)).length, 0);
  assert.equal((await s.staffQueue(admin)).length, 1);
  await s.advance(id, 1, { status: "acceptee", at: 1, ready: 9 });
  const [cooking] = await s.history("invite");
  assert.deepEqual(cooking.events, [{ status: "acceptee", at: 1, ready: 9 }]);
  // Un second appui sur la même heure est sans effet.
  assert.ok(await s.postpone(id, 9, 19));
  assert.ok(!(await s.postpone(id, 9, 29)));
  assert.equal((await s.history("invite"))[0].events[0].ready, 19);
  await s.advance(id, 2, { status: "prete", at: 2 });
  assert.ok(!(await s.postpone(id, 19, 29)));
  assert.equal((await s.staffQueue(awa)).length, 0);
  const [open] = await s.staffQueue(c1);
  assert.deepEqual([open.address, open.phone], ["Koulouba", ""]);
  assert.ok(await s.takeDelivery(id, c1.id));
  assert.ok(await s.takeDelivery(id, c1.id));
  assert.ok(!(await s.takeDelivery(id, c2.id)));
  // Le client voit son livreur pendant la course, pas avant ni après.
  await s.rename(c1.id, "Moussa");
  const rider = { name: "Moussa", phone: c1.phone };
  const seenBy = async () => (await s.history("invite"))[0].rider;
  assert.equal(await seenBy(), undefined);
  await s.advance(id, 3, { status: "en_route", at: 3 });
  assert.deepEqual(await seenBy(), rider);
  assert.deepEqual((await s.staffQueue(admin))[0].rider, rider);
  // Un nouveau mot de passe garde le prénom.
  await s.grant(c1.phone, "courier", null);
  assert.deepEqual(await seenBy(), rider);
  const [mine] = await s.staffQueue(c1);
  assert.equal(mine.rider, undefined);
  assert.equal(mine.address, "Koulouba · Portail bleu");
  assert.equal(mine.events.length, 3);
  assert.equal(mine.note, undefined);
  assert.equal((await s.staffQueue(c2)).length, 0);
  await s.advance(id, 4, { status: "livree", at: 4 });
  assert.equal(await seenBy(), undefined);
  await s.purge(Date.now() + 91 * 1440 * MIN);
  const [old] = await s.history("invite");
  assert.deepEqual([old.phone, old.address, old.total], ["", "", 3100]);
  assert.equal(old.note, undefined);
  assert.ok(!JSON.stringify(old).includes("piment"));
});
