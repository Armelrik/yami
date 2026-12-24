import test from "node:test";
import assert from "node:assert/strict";
process.env.YAMI_DB = ":memory:";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
test("plats proposés : rien n’est publié avant validation", async () => {
  const { propose, listRequests, decide, withdraw } =
    await import("./requests");
  const { getCatalog, saveImage, archive } = await import("./catalog");
  const { query } = await import("./db");
  const jpeg = Buffer.concat([Buffer.from([255, 216]), Buffer.alloc(20)]);
  const photo = async () => (await saveImage(jpeg.toString("base64")))!;
  const images = async () => (await query("SELECT 1 FROM images")).length;
  const base = {
    restaurant: "1",
    dish: "",
    name: "Soupe",
    price: 1500,
    category: 6,
    description: "",
  };
  const before = (await getCatalog()).dishes.length;
  const soup = async () =>
    (await getCatalog()).dishes.filter((d) => /^Soupe/.test(d.name));
  await propose({ ...base, image: await photo() });
  assert.equal((await getCatalog()).dishes.length, before);
  assert.equal((await listRequests("0")).length, 0);
  const [first] = await listRequests("1");
  // Une correction change d'identifiant, garde la photo et périme l'ancienne.
  await propose({ ...base, price: 9000, replaces: first.id });
  assert.equal(await decide(first.id, true), null);
  const [second] = await listRequests();
  assert.equal(second.image, first.image);
  // Un autre restaurant ne peut ni la remplacer ni la supprimer.
  await propose({
    ...base,
    restaurant: "0",
    name: "Pirate",
    replaces: second.id,
  });
  await withdraw(second.id, "0");
  assert.equal((await listRequests("1")).length, 1);
  assert.equal(await decide(second.id, true), "1");
  assert.equal(await decide(second.id, true), null);
  const [dish, ...others] = await soup();
  assert.deepEqual(
    [dish.price, dish.restaurant, others.length],
    [9000, "1", 0],
  );
  assert.equal(dish.image, first.image);
  // Modification : l'ancienne version reste en ligne, une demande par plat.
  const edit = { ...base, dish: dish.id, name: "Soupe du jour" };
  await propose({ ...edit, image: await photo() });
  await propose({ ...edit, price: 1800, image: await photo() });
  assert.equal(await images(), 2);
  const [change, ...rest] = await listRequests("1");
  assert.equal(rest.length, 0);
  assert.equal((await soup())[0].price, 9000);
  await decide(change.id, false, "Prix trop élevé");
  assert.equal((await soup())[0].name, "Soupe");
  assert.ok(!(await listRequests()).some((q) => q.id === change.id));
  assert.equal(await decide(change.id, true), null);
  assert.equal((await listRequests("1"))[0].note, "Prix trop élevé");
  await withdraw(change.id, "1");
  assert.equal(await images(), 1);
  // Sans nouvelle photo, celle du plat est conservée.
  const options = [
    {
      name: "Taille",
      kind: "one" as const,
      choices: [{ name: "XL", price: 5 }],
    },
  ];
  await propose({ ...edit, price: 1200, options });
  await decide((await listRequests("1"))[0].id, true);
  const [after] = await soup();
  assert.deepEqual([after.price, after.image], [1200, first.image]);
  assert.deepEqual(after.options, options);
  // Un plat retiré entre-temps ne revient pas.
  await propose({ ...edit, price: 1300 });
  const [late] = await listRequests("1");
  await archive("dish", dish.id);
  assert.equal(await decide(late.id, true), null);
  assert.equal((await soup()).length, 0);
  // Cent demandes au plus.
  for (let i = 0; i < 100; i++) await propose({ ...base, name: "Plat " + i });
  assert.equal(await propose(base), false);
});
