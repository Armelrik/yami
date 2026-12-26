import { after } from "next/server";
import {
  archive,
  getCatalog,
  saveDish,
  saveFeatured,
  saveImage,
  saveRestaurant,
  getSettings,
  saveSettings,
  setAvailable,
  setDemo,
  setHours,
  setOpen,
} from "../../../lib/catalog";
import { createPromo, listPromos, setPromo } from "../../../lib/promos";
import { allReviews, hideReview } from "../../../lib/reviews";
import { getRates, isRate, saveRates } from "../../../lib/commissions";
import { decide, listRequests, propose, withdraw } from "../../../lib/requests";
import { tellShop } from "../../../lib/push";
import {
  grant,
  listStaff,
  rename,
  revoke,
  underLimit,
} from "../../../lib/accounts";
import { can } from "../../../lib/access";
import {
  normalize,
  categories,
  parseCode,
  parseHours,
  parsePhone,
} from "../../../lib/core";
import { countTrials, eraseTrials } from "../../../lib/trials";
import { countRewards, getLoyalty, saveLoyalty } from "../../../lib/loyalty";
import { getPay, getZonePays, savePay, saveZonePay } from "../../../lib/pay";
import { MAX_FEATURED, parseFeatured } from "../../../lib/featured";
import { parseOptions } from "../../../lib/options";
import { currentAccount } from "../../../lib/identity";
const fail = (status: number, error: string) =>
  Response.json({ error }, { status });
const text = (v: unknown, max: number) =>
  typeof v === "string" && v.trim() && v.trim().length <= max ? v.trim() : null;
const amount = (v: unknown, min: number) =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= 1000000
    ? (v as number)
    : null;
export async function GET() {
  const me = await currentAccount();
  if (!me || !can(me, "shop", { restaurant: me.restaurant ?? undefined }))
    return new Response(null, { status: 403 });
  const catalog = await getCatalog();
  const headers = { "Cache-Control": "private, no-store" };
  if (can(me, "admin")) {
    const [
      staff,
      promos,
      reviews,
      rates,
      requests,
      trials,
      pay,
      rule,
      used,
      pays,
    ] = await Promise.all([
      listStaff(),
      listPromos(),
      allReviews(),
      getRates(),
      listRequests(),
      countTrials(),
      getPay(),
      getLoyalty(),
      countRewards(),
      getZonePays(),
    ]);
    return Response.json(
      {
        ...catalog,
        staff,
        promos,
        reviews,
        rates,
        requests,
        trials,
        pay,
        pays,
        loyalty: { ...rule, used },
      },
      { headers },
    );
  }
  return Response.json(
    {
      ...catalog,
      restaurants: catalog.restaurants.filter((r) => r.id === me.restaurant),
      dishes: catalog.dishes.filter((d) => d.restaurant === me.restaurant),
      requests: await listRequests(me.restaurant!),
    },
    { headers },
  );
}
const tell = (...args: Parameters<typeof tellShop>) =>
  after(() =>
    tellShop(...args).catch(() => console.error("Notifications indisponibles")),
  );
export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const me = await currentAccount();
  if (!me) return new Response(null, { status: 403 });
  const input = await req.json().catch(() => null);
  if (!input || typeof input !== "object")
    return fail(400, "Demande invalide.");
  const { restaurants, dishes } = await getCatalog();
  const shop = restaurants.find((r) => r.id === input.id),
    dish = dishes.find((d) => d.id === input.id);
  const ok = Response.json({ ok: true });
  if (input.action === "open" || input.action === "available") {
    const target = input.action === "open" ? shop : dish;
    if (!target || typeof input.value !== "boolean")
      return fail(400, "Demande invalide.");
    const restaurant = input.action === "open" ? shop!.id : dish!.restaurant;
    if (!can(me, "shop", { restaurant }))
      return new Response(null, { status: 403 });
    await (input.action === "open" ? setOpen : setAvailable)(
      target.id,
      input.value,
    );
    return ok;
  }
  if (input.action === "hours") {
    const hours = parseHours(input.hours);
    if (!shop) return fail(400, "Demande invalide.");
    if (!can(me, "shop", { restaurant: shop.id }))
      return new Response(null, { status: 403 });
    if (hours === null)
      return fail(
        400,
        "Indiquez deux heures différentes, d’ouverture et de fermeture.",
      );
    await setHours(shop.id, hours);
    return ok;
  }
  // La cuisine propose des plats pour son seul restaurant, jamais directement.
  const own = me.role === "kitchen" ? me.restaurant : null;
  if (own && input.action === "withdraw" && typeof input.id === "string") {
    await withdraw(input.id, own);
    return ok;
  }
  if (own && input.action === "dish") {
    if (dish && dish.restaurant !== own)
      return new Response(null, { status: 403 });
    if (!(await underLimit("carte:" + me.id, 200, 60)))
      return fail(429, "Trop de demandes. Réessayez dans une heure.");
    input.restaurant = own;
  } else if (!can(me, "admin")) return new Response(null, { status: 403 });
  const name = text(input.name, 80);
  const description = text(input.description, 300) ?? "";
  let image: string | undefined;
  if (input.action === "restaurant" || input.action === "dish") {
    if (!name) return fail(400, "Le nom est obligatoire.");
    if (input.id && !(input.action === "dish" ? dish : shop))
      return fail(404, "Élément introuvable.");
  }
  const price = amount(input.price, 1);
  const options = parseOptions(input.options ?? dish?.options ?? []);
  if (input.action === "dish") {
    if (!price) return fail(400, "Prix invalide.");
    if (!options)
      return fail(
        400,
        "Choix invalides : chaque titre et chaque proposition doit avoir un nom différent.",
      );
    if (
      !Number.isInteger(input.category) ||
      input.category < 1 ||
      input.category >= categories.length ||
      !restaurants.some((r) => r.id === input.restaurant)
    )
      return fail(400, "Catégorie ou restaurant invalide.");
  }
  if (
    (input.action === "restaurant" || input.action === "dish") &&
    input.image !== undefined
  ) {
    image =
      (typeof input.image === "string" && (await saveImage(input.image))) ||
      undefined;
    if (!image) return fail(400, "Photo refusée : format ou taille invalide.");
  }
  switch (input.action) {
    case "restaurant":
      await saveRestaurant({
        id: shop?.id,
        name: name!,
        zone: text(input.zone, 60) ?? "",
        description,
        image,
      });
      return ok;
    case "dish":
      if (own) {
        if (
          dish &&
          !image &&
          !input.request &&
          name === dish.name &&
          price === dish.price &&
          input.category === dish.category &&
          description === dish.description &&
          JSON.stringify(options) === JSON.stringify(dish.options)
        )
          return fail(400, "Aucun changement à envoyer.");
        const waiting = (await listRequests(own)).some((q) => !q.refused);
        const sent = await propose({
          restaurant: own,
          dish: dish?.id ?? "",
          replaces: typeof input.request === "string" ? input.request : "",
          name: name!,
          price: price!,
          category: input.category,
          description,
          options: options!,
          image,
        });
        if (!sent)
          return fail(409, "Trop de demandes en attente : 100 au maximum.");
        // Une seule alerte par série de plats envoyés.
        if (!waiting)
          tell(
            own,
            "admin",
            restaurants.find((r) => r.id === own)!.name + " a envoyé des plats",
          );
        return ok;
      }
      await saveDish({
        id: dish?.id,
        name: name!,
        price: price!,
        category: input.category,
        restaurant: input.restaurant,
        description,
        options: options!,
        image,
      });
      return ok;
    case "demo":
      if (typeof input.value !== "boolean")
        return fail(400, "Demande invalide.");
      await setDemo(input.value);
      return ok;
    case "featured": {
      const ids = parseFeatured(input.ids, dishes);
      if (!ids)
        return fail(
          400,
          `Choix invalide : ${MAX_FEATURED} plats de la carte au maximum.`,
        );
      await saveFeatured(ids);
      return ok;
    }
    case "loyalty": {
      const { kind } = input,
        every = amount(input.every, 0);
      if (every === null || every > 50)
        return fail(400, "Nombre de commandes invalide : 50 au maximum.");
      if (kind !== "percent" && kind !== "amount" && kind !== "delivery")
        return fail(400, "Avantage invalide.");
      const value = kind === "delivery" ? 0 : amount(input.value, 1);
      if (value === null || (kind === "percent" && value > 100))
        return fail(400, "Valeur invalide.");
      await saveLoyalty({ every, kind, value });
      return ok;
    }
    case "pay": {
      const value = amount(input.value, 0);
      if (value === null) return fail(400, "Montant invalide.");
      await savePay(value);
      return ok;
    }
    case "erase-trials":
      return Response.json(await eraseTrials());
    case "decide": {
      if (typeof input.id !== "string" || typeof input.value !== "boolean")
        return fail(400, "Demande invalide.");
      const note = text(input.note, 200) ?? "";
      if (!input.value && !note)
        return fail(400, "Indiquez le motif, en 200 caractères au maximum.");
      const restaurant = await decide(input.id, input.value, note);
      if (!restaurant)
        return fail(409, "Cette demande a changé. Rechargez la page.");
      if (!(await listRequests(restaurant)).some((q) => !q.refused))
        tell(restaurant, "kitchen", "Yami a traité vos demandes de plats.");
      return ok;
    }
    case "archive":
      if (!shop && !dish) return fail(404, "Élément introuvable.");
      if (input.kind !== "dish" && input.kind !== "restaurant")
        return fail(400, "Demande invalide.");
      await archive(input.kind, input.id);
      return ok;
    case "settings": {
      const delivery = amount(input.delivery, 0),
        service = amount(input.service, 0),
        minimum = amount(input.minimum, 0);
      if (delivery === null || service === null || minimum === null)
        return fail(400, "Frais invalides.");
      const phone = input.phone ? parsePhone(input.phone) : "";
      if (phone === null) return fail(400, "Téléphone de contact invalide.");
      const email = text(input.email, 120) ?? "";
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return fail(400, "E-mail de contact invalide.");
      const { zones, fees } = await getSettings();
      await saveSettings({
        delivery,
        service,
        minimum,
        zones,
        fees,
        phone,
        email,
        eta: text(input.eta, 40) ?? "",
        editor: text(input.editor, 120) ?? "",
        address: text(input.address, 200) ?? "",
      });
      return ok;
    }
    case "zone": {
      const settings = await getSettings(),
        { zones, fees } = settings;
      const name = text(input.name, 60)?.replaceAll(" · ", " "),
        fee = input.fee === null ? undefined : amount(input.fee, 0),
        pay = input.pay === null ? undefined : amount(input.pay, 0);
      if (!name) return fail(400, "Indiquez le nom du quartier.");
      if (fee === null || pay === null) return fail(400, "Montant invalide.");
      if (input.add) {
        if (zones.some((z) => normalize(z) === normalize(name)))
          return fail(409, "Ce quartier est déjà dans la liste.");
        if (zones.length >= 100) return fail(400, "100 quartiers au maximum.");
      } else if (!zones.includes(name))
        return fail(404, "Quartier introuvable.");
      const { [name]: _, ...others } = fees;
      await saveZonePay(name, pay);
      await saveSettings({
        ...settings,
        zones: input.add ? [...zones, name] : zones,
        fees: fee === undefined ? others : { ...others, [name]: fee },
      });
      return ok;
    }
    case "zone-remove": {
      const settings = await getSettings(),
        zones = settings.zones.filter((z) => z !== input.name);
      if (!zones.length) return fail(400, "Gardez au moins un quartier.");
      const { [String(input.name)]: _, ...fees } = settings.fees;
      await saveSettings({ ...settings, zones, fees });
      await saveZonePay(String(input.name));
      return ok;
    }
    case "staff": {
      const phone = parsePhone(input.phone);
      if (!phone) return fail(400, "Numéro invalide : 8 chiffres attendus.");
      if (phone === me.phone)
        return fail(400, "Vous ne pouvez pas modifier votre propre accès ici.");
      const { role } = input;
      if (role !== "kitchen" && role !== "courier" && role !== "admin")
        return fail(400, "Rôle invalide.");
      if (
        role === "kitchen" &&
        !restaurants.some((r) => r.id === input.restaurant)
      )
        return fail(400, "Choisissez un restaurant.");
      const password = await grant(
        phone,
        role,
        role === "kitchen" ? input.restaurant : null,
        undefined,
        text(input.name, 40),
      );
      return Response.json({ phone, password });
    }
    case "staff-name": {
      const name = text(input.name, 40);
      if (!name) return fail(400, "Prénom invalide : 40 caractères au plus.");
      if (!(await listStaff()).some((s) => s.id === input.id))
        return fail(404, "Accès introuvable.");
      await rename(input.id, name);
      return ok;
    }
    case "promo": {
      const code = parseCode(input.code),
        { kind } = input;
      if (!code)
        return fail(400, "Code invalide : 3 à 20 lettres ou chiffres.");
      if (kind !== "percent" && kind !== "amount" && kind !== "delivery")
        return fail(400, "Avantage invalide.");
      const value = kind === "delivery" ? 0 : amount(input.value, 1),
        minimum = amount(input.minimum, 0),
        limit = input.limit === null ? null : amount(input.limit, 1);
      if (value === null || (kind === "percent" && value > 100))
        return fail(400, "Valeur invalide.");
      if (minimum === null) return fail(400, "Minimum invalide.");
      if (input.limit !== null && limit === null)
        return fail(400, "Nombre d’utilisations invalide.");
      const expires = input.expires
        ? Date.parse(input.expires + "T23:59:59.999Z")
        : null;
      if (expires !== null && !(expires > Date.now()))
        return fail(400, "Le dernier jour doit être aujourd’hui ou plus tard.");
      if (!(await createPromo({ code, kind, value, minimum, limit, expires })))
        return fail(409, "Ce code existe déjà.");
      return ok;
    }
    case "promo-active": {
      const code = parseCode(input.code);
      if (!code || typeof input.value !== "boolean")
        return fail(400, "Demande invalide.");
      await setPromo(code, input.value);
      return ok;
    }
    case "commissions": {
      const shops = Object.entries(input.shops ?? {});
      if (
        !isRate(input.base) ||
        !shops.every(
          ([id, rate]) => isRate(rate) && restaurants.some((r) => r.id === id),
        )
      )
        return fail(400, "Taux invalide : de 0 à 100 %.");
      await saveRates({
        base: input.base,
        shops: Object.fromEntries(shops) as Record<string, number>,
      });
      return ok;
    }
    case "review":
      if (typeof input.id !== "string" || typeof input.value !== "boolean")
        return fail(400, "Demande invalide.");
      await hideReview(input.id, input.value);
      return ok;
    case "revoke": {
      const target = (await listStaff()).find((s) => s.id === input.id);
      if (!target) return fail(404, "Accès introuvable.");
      if (target.id === me.id)
        return fail(400, "Vous ne pouvez pas retirer votre propre accès.");
      await revoke(target.id);
      return ok;
    }
  }
  return fail(400, "Action inconnue.");
}
