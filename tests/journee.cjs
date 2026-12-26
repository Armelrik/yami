// Répétition générale : une journée de commandes simultanées, puis les comptes
// comparés à un livre tenu à part. À lancer sur une base vide :
// BASE_URL=http://localhost:3000 SETUP_TOKEN=test node tests/journee.cjs
const BASE = process.env.BASE_URL || "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(BASE + "/"))
  throw Error(
    "Réservé à une copie locale : cette répétition crée des commandes.",
  );
const CLIENTS = Number(process.env.CLIENTS || 40),
  ROUNDS = 4,
  RATE = { base: 1000, shops: { 1: 1250 } },
  FEE = { Dassasgho: [1000, 800], Gounghin: [300, 500] },
  ZONES = ["Koulouba", "Dassasgho", "Gounghin"],
  EVERY = 2,
  PROMO = { code: "JOURNEE", value: 700, limit: 6 };
// Hasard reproductible.
let seed = Number(process.env.SEED || 7);
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const pick = (list) => list[Math.floor(random() * list.length)];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const check = (ok, text) => ok || problems.push(text);
const same = (a, b, text) => check(a === b, `${text} : ${a} au lieu de ${b}`);
let machines = 0;
// Un appareil : ses cookies, sa propre adresse réseau.
function device() {
  const jar = new Map(),
    ip = "10.0.0." + ++machines;
  return async (method, path, body) => {
    const r = await fetch(BASE + path, {
      method,
      headers: {
        "x-forwarded-for": ip,
        "x-real-ip": ip,
        cookie: [...jar].map(([k, v]) => k + "=" + v).join("; "),
        ...(body && { "content-type": "application/json" }),
      },
      body: body && JSON.stringify(body),
    });
    for (const c of r.headers.getSetCookie()) {
      const [k, v] = c.split(";")[0].split("=");
      jar.set(k, v);
    }
    const text = await r.text();
    check(r.status < 500, `${method} ${path} : erreur ${r.status}`);
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {}
    return { status: r.status, data };
  };
}
const must = async (promise, what) => {
  const r = await promise;
  if (r.status !== 200) throw Error(`${what} : ${r.status} ${r.data?.error}`);
  return r.data;
};
(async () => {
  const start = Date.now(),
    admin = device();
  await must(
    admin("POST", "/api/session", {
      phone: "70000000",
      password: "mot de passe admin",
      setup: process.env.SETUP_TOKEN || "test",
    }),
    "Installation",
  );
  const manage = (body) =>
    must(admin("POST", "/api/manage", body), "Réglage " + body.action);
  const data = await must(admin("GET", "/api/manage"), "Réglages");
  same(data.settings.minimum, 1500, "Minimum au départ");
  same(data.rates.base, 1000, "Commission au départ");
  await manage({ action: "demo", value: true });
  await manage({ action: "commissions", ...RATE });
  for (const [name, [fee, pay]] of Object.entries(FEE))
    await manage({ action: "zone", name, fee, pay });
  await manage({ action: "loyalty", every: EVERY, kind: "delivery" });
  await manage({
    action: "promo",
    code: PROMO.code,
    kind: "amount",
    value: PROMO.value,
    minimum: 0,
    limit: PROMO.limit,
    expires: "",
  });
  const shops = data.restaurants.slice(0, 4);
  const staff = async (phone, role, restaurant) => {
    const { password } = await manage({
      action: "staff",
      phone,
      role,
      restaurant,
    });
    const d = device();
    await must(
      d("POST", "/api/session", { phone, password }),
      "Accès " + phone,
    );
    return d;
  };
  const kitchens = await Promise.all(
    shops.map((s, i) => staff("7100000" + i, "kitchen", s.id)),
  );
  const riders = [];
  for (const i of [0, 1, 2]) riders.push(await staff("7200000" + i, "courier"));
  let open = true;
  const orders = new Map();
  const move = (who, id, status, more) =>
    who("PATCH", "/api/orders", { id, status, ...more });
  // Chaque cuisine traite sa file, parfois par deux appuis à la suite.
  const cook = async (kitchen, i) => {
    while (open) {
      const queue = (await kitchen("GET", "/api/orders?vue=pro")).data ?? [];
      for (const o of queue) {
        check(
          o.lines[0].restaurant === shops[i].id,
          "Commande d’un autre restaurant",
        );
        check(o.pay === undefined, "Paie du livreur visible en cuisine");
        const last = o.events.at(-1)?.status ?? "recue";
        if (last === "recue") {
          if (random() < 0.1) await move(kitchen, o.id, "refusee");
          else {
            const twice = await Promise.all([
              move(kitchen, o.id, "acceptee", { minutes: 15 }),
              move(kitchen, o.id, "acceptee", { minutes: 15 }),
            ]);
            check(
              twice.filter((r) => r.status === 200).length <= 1,
              "Commande acceptée deux fois",
            );
          }
        } else if (last === "acceptee") {
          const other = kitchens[(i + 1) % kitchens.length];
          const r = await move(other, o.id, "prete");
          check(r.status === 403, "Un restaurant agit chez un autre");
          await move(kitchen, o.id, "prete");
        }
      }
      await pause(20);
    }
  };
  // Les livreurs se disputent les courses ; un seul obtient chacune.
  const ride = async (rider) => {
    while (open) {
      for (const o of (await rider("GET", "/api/orders?vue=pro")).data ?? []) {
        const last = o.events.at(-1).status;
        if (last === "prete") await move(rider, o.id, "en_route");
        else if (last === "en_route")
          await Promise.all([
            move(rider, o.id, "livree"),
            move(rider, o.id, "livree"),
          ]);
      }
      await pause(20);
    }
  };
  // L'administrateur annule de temps en temps une commande déjà lancée.
  const disturb = async () => {
    while (open) {
      const all = (await admin("GET", "/api/orders?vue=pro")).data ?? [];
      const target = all.find(
        (o) =>
          ["acceptee", "prete", "en_route"].includes(o.events.at(-1)?.status) &&
          random() < 0.05,
      );
      if (target) await move(admin, target.id, "annulee");
      await pause(120);
    }
  };
  const done = (o) =>
    ["livree", "refusee", "annulee"].includes(o.events.at(-1)?.status);
  const buy = async (n) => {
    const client = device(),
      zone = ZONES[n % ZONES.length],
      phone = String(73000000 + n);
    await pause(n * 15);
    for (let i = 0; i < ROUNDS; i++) {
      const shop = pick(shops),
        dish = pick(
          data.dishes.filter(
            (d) => d.restaurant === shop.id && !d.options.length,
          ),
        ),
        count = Math.ceil(1500 / dish.price) + Math.floor(random() * 2);
      const form = {
        cart: { [dish.id]: count },
        customer: "Client " + n,
        phone,
        address: zone + " · Repère " + n,
        promo: i === 0 && n % 3 === 0 ? PROMO.code : "",
      };
      if (dish.price < 1500) {
        const low = await client("POST", "/api/orders", {
          ...form,
          cart: { [dish.id]: 1 },
        });
        same(low.status, 409, "Commande sous le minimum");
      }
      let quote = await client("POST", "/api/orders", form);
      if (quote.status === 409 && form.promo)
        quote = await client("POST", "/api/orders", { ...form, promo: "" });
      if (quote.status !== 200) {
        check(false, `Devis refusé : ${quote.status} ${quote.data?.error}`);
        continue;
      }
      let o = quote.data;
      // Connexion lente : la même confirmation part deux fois.
      const confirm = () => client("POST", "/api/orders", { id: o.id });
      let sent = await Promise.all([confirm(), confirm()]);
      if (sent.every((r) => r.status === 409) && form.promo) {
        o = (await client("POST", "/api/orders", { ...form, promo: "" })).data;
        sent = [await confirm()];
      }
      if (!sent.every((r) => r.data?.ok)) {
        check(
          false,
          `Confirmation refusée : ${sent[0].status} ${sent[0].data?.error}`,
        );
        continue;
      }
      orders.set(o.id, { ...o, shop: shop.id, zone, phone, dish, count });
      if (random() < 0.1) await move(client, o.id, "annulee");
      // Attend la fin avant de recommander, comme un vrai client.
      for (let t = 0; ; t++) {
        const mine = (await client("GET", "/api/orders")).data;
        check(
          mine.every(
            (x) => orders.get(x.id)?.phone === phone || !orders.has(x.id),
          ),
          "Commande d’un autre client",
        );
        const now = mine.find((x) => x.id === o.id);
        if (now && done(now)) {
          Object.assign(orders.get(o.id), { events: now.events });
          break;
        }
        if (t > 400) {
          check(false, "Commande restée bloquée");
          break;
        }
        await pause(60);
      }
    }
    // Deux onglets : l'avantage gagné ne doit servir qu'une fois.
    const state = (await client("GET", "/api/orders?vue=fidelite")).data;
    if (!state?.ready) return 0;
    const form = {
      cart: { 1: 1 },
      customer: "Client " + n,
      phone,
      address: zone + " · Repère " + n,
    };
    const tabs = await Promise.all(
      [1, 2].map(() => client("POST", "/api/orders", form)),
    );
    const both = await Promise.all(
      tabs.map((t) => client("POST", "/api/orders", { id: t.data.id })),
    );
    same(
      both.filter((r) => r.data?.ok).length,
      1,
      "Avantage utilisé dans deux onglets",
    );
    for (const [k, r] of both.entries())
      if (r.data?.ok) await move(client, tabs[k].data.id, "annulee");
    return 1;
  };
  const work = [...kitchens.map(cook), ...riders.map(ride), disturb()];
  const tabs = (
    await Promise.all(Array.from({ length: CLIENTS }, (_, n) => buy(n)))
  ).reduce((a, b) => a + b, 0);
  await pause(300);
  open = false;
  await Promise.all(work);
  // Les commandes des deux onglets, prises en main avant leur annulation, sont
  // terminées ici ; seules les commandes suivies entrent dans le livre.
  const extra = (await admin("GET", "/api/orders?vue=pro")).data.filter(
    (o) => !orders.has(o.id),
  );
  for (const o of extra) if (!done(o)) await move(admin, o.id, "annulee");
  const all = [...orders.values()];
  for (const o of extra)
    if (o.events.at(-1)?.status === "livree")
      all.push({
        ...o,
        shop: o.lines[0].restaurant,
        zone: o.address.split(" · ")[0],
        dish: { price: o.lines[0].price },
        count: o.lines[0].count,
      });
  // Le livre : recalculé à la main, sans les fonctions du site.
  const book = {
    orders: 0,
    dishes: 0,
    delivery: 0,
    service: 0,
    discount: 0,
    commission: 0,
    pay: 0,
    cash: 0,
  };
  const owed = Object.fromEntries(shops.map((s) => [s.id, 0]));
  const count = {};
  let rewards = 0,
    promos = 0;
  for (const o of all) {
    const end = o.events?.at(-1)?.status;
    count[end] = (count[end] || 0) + 1;
    const steps = (o.events ?? []).map((e) => e.status);
    same(new Set(steps).size, steps.length, "Étape en double");
    const dishes = o.dish.price * o.count,
      [fee, pay] = FEE[o.zone] ?? [500, 500];
    // Une commande refusée ou annulée rend son code.
    if (o.promo && end === "livree") promos++;
    if (o.loyalty) rewards++;
    const line = {
      dishes,
      delivery: o.loyalty ? 0 : fee,
      service: 100,
      discount: o.promo ? Math.min(dishes, PROMO.value) : 0,
    };
    for (const [ours, theirs] of [
      ["dishes", "subtotal"],
      ["delivery", "delivery"],
      ["service", "service"],
      ["discount", "discount"],
    ])
      same(o[theirs], line[ours], "Devis, " + ours);
    const cash = dishes + line.delivery + 100 - line.discount;
    same(o.total, cash, "Total du client");
    if (end !== "livree") continue;
    const part = Math.round(
      (dishes * (RATE.shops[o.shop] ?? RATE.base)) / 10000,
    );
    for (const k of Object.keys(line)) book[k] += line[k];
    book.orders++;
    book.commission += part;
    book.pay += pay;
    book.cash += cash;
    owed[o.shop] += dishes - part;
  }
  const day = (t) => new Date(t).toISOString().slice(0, 10),
    span = `du=${day(start - 86400000)}&au=${day(Date.now() + 86400000)}`;
  const report = await must(admin("GET", "/api/report?" + span), "Rapport");
  for (const k of Object.keys(book))
    same(report.total[k], book[k], "Rapport, " + k);
  const get = () => must(admin("GET", "/api/settlements"), "Soldes");
  let { balances } = await get();
  const sum = (kind, key) =>
    balances.filter((b) => b.kind === kind).reduce((s, b) => s + b[key], 0);
  same(
    sum("courier", "due"),
    book.cash - book.pay,
    "À remettre par les livreurs",
  );
  same(sum("courier", "kept"), book.pay, "Gains des livreurs");
  for (const s of shops)
    same(
      balances.find((b) => b.kind === "restaurant" && b.id === s.id)?.due ?? 0,
      owed[s.id],
      "Dû à " + s.name,
    );
  // Chaque personne voit les mêmes chiffres que l'administrateur.
  for (const [i, k] of kitchens.entries()) {
    const mine = await must(
      k("GET", "/api/report?vue=restaurant&" + span),
      "Chiffres restaurant",
    );
    same(mine.due, owed[shops[i].id], "Mes chiffres, " + shops[i].name);
  }
  let kept = 0,
    cash = 0;
  for (const r of riders) {
    const mine = await must(
      r("GET", "/api/report?vue=livreur&" + span),
      "Chiffres livreur",
    );
    kept += mine.kept;
    cash += mine.cash;
  }
  same(kept, book.pay, "Mes chiffres, gains des livreurs");
  same(cash, book.cash, "Mes chiffres, espèces des livreurs");
  // Remises : une moitié, puis le reste demandé deux fois en même temps.
  const settle = (b, amount) =>
    admin("POST", "/api/settlements", {
      id: crypto.randomUUID(),
      kind: b.kind,
      target: b.id,
      amount,
    });
  for (const b of balances.filter((b) => b.due > 1)) {
    const half = Math.floor(b.due / 2);
    await must(settle(b, half), "Première remise");
    const twice = await Promise.all([
      settle(b, b.due - half),
      settle(b, b.due - half),
    ]);
    same(
      twice.filter((r) => r.status === 200).length,
      1,
      "Reste enregistré deux fois, " + b.name,
    );
  }
  ({ balances } = await get());
  for (const b of balances) same(b.settled, b.due, "Solde final, " + b.name);
  check(promos <= PROMO.limit, "Code promo au-delà de sa limite : " + promos);
  same(
    book.cash - book.pay - Object.values(owed).reduce((a, b) => a + b, 0),
    book.commission + book.service + book.delivery - book.discount - book.pay,
    "Reste à Yami",
  );
  console.log(
    `${all.length} commandes`,
    JSON.stringify(count),
    `${promos} codes, ${rewards} avantages, ${tabs} doubles onglets, ${Math.round((Date.now() - start) / 1000)} s`,
  );
  console.log("Livre", JSON.stringify(book));
  if (problems.length) {
    const seen = {};
    for (const p of problems) seen[p] = (seen[p] || 0) + 1;
    console.log("PROBLÈMES", JSON.stringify(seen, null, 1));
    process.exit(1);
  }
  console.log("Comptes justes au franc près.");
})().catch((e) => {
  console.error(e.message, problems.slice(0, 10));
  process.exit(1);
});
