import test from "node:test";
import assert from "node:assert/strict";
import { createECDH, randomBytes } from "node:crypto";
import * as webpush from "web-push";
process.env.YAMI_DB = ":memory:";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
const device = (name: string) => {
  const key = createECDH("prime256v1");
  return {
    endpoint: "https://fcm.googleapis.com/fcm/send/" + name,
    keys: {
      p256dh: key.generateKeys("base64url"),
      auth: randomBytes(16).toString("base64url"),
    },
  };
};
test("abonnement : seuls les services des navigateurs sont acceptés", async () => {
  const { parseSubscription } = await import("./push");
  const good = device("a");
  assert.deepEqual(parseSubscription(good), good);
  for (const endpoint of [
    "https://web.push.apple.com/x",
    "https://updates.push.services.mozilla.com/wpush/v2/x",
    "https://wns2-par02p.notify.windows.com/w/?token=x",
  ])
    assert.ok(parseSubscription({ ...good, endpoint }), endpoint);
  for (const endpoint of [
    "http://fcm.googleapis.com/x",
    "https://fcm.googleapis.com:8443/x",
    "https://fcm.googleapis.com.exemple.com/x",
    "https://exemple.com/fcm.googleapis.com",
    "https://169.254.169.254/",
    "https://u@localhost/",
    "",
    null,
  ])
    assert.equal(parseSubscription({ ...good, endpoint }), null);
  assert.equal(parseSubscription({ ...good, keys: { auth: "x" } }), null);
  assert.equal(parseSubscription(null), null);
});
test("suivi client : ses seules commandes, sans relancer un appareil disparu", async () => {
  const p = await import("./push");
  const { query } = await import("./db");
  const { adoptOrders, purge } = await import("./store");
  await p.follow("client-a", device("a"));
  await p.follow("client-b", device("b"));
  const order: any = {
    id: crypto.randomUUID(),
    restaurantName: "Le Maquis",
    customer: "Cliente Secrète",
    phone: "+22670999999",
    address: "Koulouba · Portail bleu",
    total: 3500,
    events: [
      { status: "acceptee", at: 1, ready: Date.parse("2099-01-01T19:40:00Z") },
    ],
  };
  let seen: string[] = [],
    texts = "";
  const send = async (s: { endpoint: string }, text: string) => {
    seen.push(s.endpoint.split("/").at(-1)!);
    texts += text;
  };
  const found = { order, owner: "client-a" };
  for (const status of [
    "recue",
    "acceptee",
    "prete",
    "en_route",
    "livree",
    "refusee",
    "annulee",
  ] as const)
    await p.tellClient(found, status, send);
  assert.deepEqual(seen, Array(5).fill("a"));
  assert.equal(await p.tellClient(found, "retard", send), 1);
  assert.match(
    texts,
    /pris du retard\. Votre commande sera prête vers 19:40\./,
  );
  assert.match(texts, /Elle sera prête vers 19:40\./);
  assert.match(texts, /Préparez 3\s500\sF CFA/);
  for (const secret of ["Secrète", "70999999", "Koulouba"])
    assert.ok(!texts.includes(secret), secret);
  await p.unfollow("client-b", device("a").endpoint);
  await adoptOrders("client-a", "compte-a");
  assert.equal(await p.tellClient(found, "livree", send), 0);
  const own = { order, owner: "compte-a" };
  assert.equal(await p.tellClient(own, "livree", send), 1);
  await p.tellClient(own, "livree", async () => {
    throw Object.assign(Error(), { statusCode: 410 });
  });
  const left = async () => (await query("SELECT 1 FROM client_devices")).length;
  assert.equal(await left(), 1);
  await purge(Date.now() + 31 * 86400000);
  assert.equal(await left(), 0);
});
test("notifications : bons destinataires, sans coordonnées, appareils périmés oubliés", async () => {
  const p = await import("./push");
  const { grant, openSession, closeSession, revoke } =
    await import("./accounts");
  const { query } = await import("./db");
  const join = async (
    phone: string,
    role: "admin" | "kitchen" | "courier",
    shop: string | null,
    name: string,
  ) => {
    await grant(phone, role, shop);
    const { account, token } = await openSession(phone);
    await p.subscribe(account.id, token, device(name));
    return { ...account, token };
  };
  const admin = await join("+22670000000", "admin", null, "admin");
  const cook = await join("+22670000001", "kitchen", "1", "maquis");
  await join("+22670000002", "kitchen", "2", "autre");
  const rider = await join("+22670000003", "courier", null, "moto");
  await join("+22670000004", "courier", null, "velo");
  const order: any = {
    id: crypto.randomUUID(),
    restaurantName: "Le Maquis",
    customer: "Cliente Secrète",
    phone: "+22670999999",
    address: "Koulouba · Portail bleu",
    total: 3500,
    lines: [],
    events: [],
  };
  let seen: string[] = [],
    texts = "";
  const send = async (s: { endpoint: string }, text: string) => {
    seen.push(s.endpoint.split("/").at(-1)!);
    texts += text;
  };
  const who = async (
    status: Parameters<typeof p.announce>[1],
    actor?: string,
    courier?: string,
  ) => {
    seen = [];
    await p.announce({ order, restaurant: "1", courier }, status, actor, send);
    return seen.sort().join();
  };
  assert.equal(await who("recue"), "admin,maquis");
  assert.equal(await who("acceptee", cook.id), "");
  assert.equal(await who("prete", cook.id), "moto,velo");
  assert.equal(await who("refusee", cook.id), "admin");
  assert.equal(await who("annulee"), "admin,maquis");
  assert.equal(await who("annulee", admin.id, rider.id), "maquis,moto");
  // Rappels : sans réponse, Yami est prévenu aussi ; pour cuisiner, non.
  const reminded = async (kind: "attente" | "debut") => {
    seen = [];
    await p.remind({ order, restaurant: "1" }, kind, send);
    return seen.sort().join();
  };
  assert.equal(await reminded("attente"), "admin,maquis");
  assert.equal(await reminded("debut"), "maquis");
  assert.ok(texts.includes("Koulouba"));
  for (const secret of ["Secrète", "70999999", "Portail"])
    assert.ok(!texts.includes(secret), secret);
  // Le message réel est chiffré et signé avec des clés stables.
  const keys = await p.pushKeys();
  assert.deepEqual(await p.pushKeys(), keys);
  const real = webpush.generateRequestDetails(
    device("x"),
    texts.slice(0, 200),
    {
      vapidDetails: { subject: "https://yami.invalid", ...keys },
    },
  );
  assert.ok(real.body.length > 200 && !real.body.includes("Koulouba"));
  // Un appareil disparu est oublié, une panne passagère non.
  const fails = (statusCode: number) => async () => {
    throw Object.assign(Error(), { statusCode });
  };
  const count = async () => (await query("SELECT 1 FROM push_devices")).length;
  const url = device("maquis").endpoint;
  assert.equal(await p.testDevice(cook, url, fails(500)), 0);
  assert.equal(await count(), 5);
  assert.equal(await p.testDevice(admin, url, send), 0);
  assert.equal(await p.testDevice(cook, url, send), 1);
  assert.equal(await p.testDevice(cook, url, fails(410)), 0);
  assert.equal(await count(), 4);
  await closeSession(rider.token);
  await revoke(admin.id);
  assert.equal(await count(), 2);
});
