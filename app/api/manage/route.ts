import {
  archive,
  getCatalog,
  saveDish,
  saveImage,
  saveRestaurant,
  saveSettings,
  setAvailable,
  setHours,
  setOpen,
} from "../../../lib/catalog";
import { grant, listStaff, revoke } from "../../../lib/accounts";
import { can } from "../../../lib/access";
import { categories, parseHours, parsePhone } from "../../../lib/core";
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
  if (can(me, "admin"))
    return Response.json({ ...catalog, staff: await listStaff() }, { headers });
  return Response.json(
    {
      ...catalog,
      restaurants: catalog.restaurants.filter((r) => r.id === me.restaurant),
      dishes: catalog.dishes.filter((d) => d.restaurant === me.restaurant),
    },
    { headers },
  );
}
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
  if (!can(me, "admin")) return new Response(null, { status: 403 });
  const name = text(input.name, 80);
  const description = text(input.description, 300) ?? "";
  let image: string | undefined;
  if (input.action === "restaurant" || input.action === "dish") {
    if (!name) return fail(400, "Le nom est obligatoire.");
    if (input.id && !(input.action === "dish" ? dish : shop))
      return fail(404, "Élément introuvable.");
  }
  const price = amount(input.price, 1);
  if (input.action === "dish") {
    if (!price) return fail(400, "Prix invalide.");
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
      await saveDish({
        id: dish?.id,
        name: name!,
        price: price!,
        category: input.category,
        restaurant: input.restaurant,
        description,
        image,
      });
      return ok;
    case "archive":
      if (!shop && !dish) return fail(404, "Élément introuvable.");
      if (input.kind !== "dish" && input.kind !== "restaurant")
        return fail(400, "Demande invalide.");
      await archive(input.kind, input.id);
      return ok;
    case "settings": {
      const zones = (Array.isArray(input.zones) ? input.zones : [])
        .map((z: unknown) => text(z, 60)?.replaceAll(" · ", " "))
        .filter(Boolean);
      const delivery = amount(input.delivery, 0),
        service = amount(input.service, 0);
      if (delivery === null || service === null)
        return fail(400, "Frais invalides.");
      if (!zones.length || zones.length > 100)
        return fail(400, "Indiquez au moins un quartier.");
      const phone = input.phone ? parsePhone(input.phone) : "";
      if (phone === null) return fail(400, "Téléphone de contact invalide.");
      const email = text(input.email, 120) ?? "";
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return fail(400, "E-mail de contact invalide.");
      await saveSettings({
        delivery,
        service,
        zones,
        phone,
        email,
        eta: text(input.eta, 40) ?? "",
        editor: text(input.editor, 120) ?? "",
        address: text(input.address, 200) ?? "",
      });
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
      );
      return Response.json({ phone, password });
    }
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
