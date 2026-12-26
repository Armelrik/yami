import type { OrderEvent } from "./flow";
import { dishOf, readKey, type Group } from "./options";
export const categories = [
  "Tout",
  "Riz",
  "Grillades",
  "Pizza",
  "Boissons",
  "Desserts",
  "Plats du pays",
  "Burgers",
  "Petit-déj",
];
export type Restaurant = {
  id: string;
  name: string;
  image: string;
  zone: string;
  description: string;
  // Plage quotidienne « 11:00-22:30 », vide si le restaurant n'en a pas.
  hours: string;
  // Interrupteur du restaurant ; « open » tient aussi compte des horaires.
  enabled: boolean;
  open: boolean;
  // Moyenne des notes, 0 sans avis.
  rating: number;
  reviews: number;
};
export type Dish = {
  id: string;
  restaurant: string;
  name: string;
  price: number;
  category: number;
  image: string;
  description: string;
  options: Group[];
  available: boolean;
};
export type Settings = {
  delivery: number;
  service: number;
  // Minimum de plats, avant réduction ; 0 : aucun.
  minimum: number;
  eta: string;
  zones: string[];
  // Prix propre à un quartier ; absent, les frais généraux s'appliquent.
  fees: Record<string, number>;
  editor: string;
  phone: string;
  email: string;
  address: string;
};
export const defaults: Settings = {
  delivery: 500,
  service: 100,
  minimum: 1500,
  eta: "",
  zones: [
    "Ouaga 2000",
    "Koulouba",
    "Zone du Bois",
    "Patte d’Oie",
    "Gounghin",
    "Dassasgho",
  ],
  fees: {},
  editor: "",
  phone: "",
  email: "",
  address: "",
};
// Ce qu'il manque au panier pour pouvoir commander.
export const missing = (s: Settings, subtotal: number) =>
  Math.max(0, s.minimum - subtotal);
export const ownFee = ({ fees }: Settings, zone?: string) =>
  zone !== undefined && Object.hasOwn(fees, zone) ? fees[zone] : undefined;
export const deliveryFee = (s: Settings, zone?: string) =>
  ownFee(s, zone) ?? s.delivery;
export const feeRange = (s: Settings) => {
  const all = s.zones.map((z) => deliveryFee(s, z));
  return [Math.min(...all), Math.max(...all)];
};
export type Catalog = {
  restaurants: Restaurant[];
  dishes: Dish[];
  settings: Settings;
  // Plats mis en avant à l'accueil, dans l'ordre.
  featured?: string[];
};
// Quantité par plat et par choix ; voir cartKey.
export type Cart = Record<string, number>;
const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
export function parseHours(input: unknown) {
  if (input === "") return "";
  if (typeof input !== "string") return null;
  const parts = input.split("-");
  return parts.length === 2 &&
    parts.every((p) => clock.test(p)) &&
    parts[0] !== parts[1]
    ? input
    : null;
}
// Ouagadougou est à l'heure UTC toute l'année ; une plage peut passer minuit.
export function withinHours(hours: string, now = new Date()) {
  if (!hours) return true;
  const [from, to] = hours.split("-"),
    at = now.toISOString().slice(11, 16);
  return from < to ? at >= from && at < to : at >= from || at < to;
}
export function shopStatus({ open, enabled, hours }: Restaurant) {
  const [from, to] = hours.split("-");
  if (open) return to ? "Ouvert jusqu’à " + to : "Ouvert";
  return enabled && from ? "Ouvre à " + from : "Fermé";
}
// Recherche sans tenir compte des accents ni des majuscules.
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
export const money = (n: number) => n.toLocaleString("fr-FR") + " F CFA";
// Numéro burkinabè, indicatif facultatif : renvoie +226XXXXXXXX ou null.
export function parsePhone(input: unknown) {
  if (typeof input !== "string" || input.length > 30) return null;
  const digits = input
    .replace(/[\s.\-]/g, "")
    .replace(/^(\+|00)?226(?=\d{8}$)/, "");
  return /^\d{8}$/.test(digits) ? "+226" + digits : null;
}
export type Benefit = (subtotal: number) => {
  discount: number;
  freeDelivery: boolean;
};
export type Promo = {
  code: string;
  kind: "percent" | "amount" | "delivery";
  value: number;
  minimum: number;
  limit: number | null;
  expires: number | null;
  active: boolean;
  used: number;
};
export type Review = { rating: number; comment: string; at: number };
export function parseCode(input: unknown) {
  const code = typeof input === "string" ? input.trim().toUpperCase() : "";
  return /^[A-Z0-9]{3,20}$/.test(code) ? code : null;
}
// Un pourcentage est arrondi aux 5 F CFA inférieurs, la plus petite pièce.
export const benefit =
  ({ kind, value }: Pick<Promo, "kind" | "value">): Benefit =>
  (subtotal) => ({
    freeDelivery: kind === "delivery",
    discount:
      kind === "percent"
        ? Math.floor((subtotal * value) / 500) * 5
        : kind === "amount"
          ? value
          : 0,
  });
export const promoLabel = ({ kind, value }: Pick<Promo, "kind" | "value">) =>
  kind === "percent"
    ? `−${value} %`
    : kind === "amount"
      ? "−" + money(value)
      : "Livraison offerte";
export const ratingLabel = ({ rating, reviews }: Restaurant) =>
  `★ ${rating.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} (${reviews} avis)`;
export function quote(
  cart: Cart,
  catalog: Catalog,
  benefits: Benefit[] = [],
  zone?: string,
) {
  const entries = Object.entries(cart);
  if (entries.length > 50) throw Error("Panier trop long");
  const lines = entries.map(([id, count]) => {
    const dish = catalog.dishes.find((d) => d.id === dishOf(id));
    const chosen = dish?.available && readKey(dish, id);
    if (!chosen) throw Error("Plat indisponible");
    if (!Number.isInteger(count) || count < 1 || count > 20)
      throw Error("Quantité invalide");
    const { image, restaurant, category } = dish,
      { price, names } = chosen;
    const name = [dish.name, names.join(", ")].filter(Boolean).join(" · ");
    return { id, name, price, image, category, restaurant, count };
  });
  if (new Set(lines.map((l) => l.restaurant)).size > 1)
    throw Error("Un seul restaurant par commande");
  const subtotal = lines.reduce((s, l) => s + l.price * l.count, 0);
  const offers = benefits.map((b) => b(subtotal));
  const discount = Math.min(
    subtotal,
    offers.reduce((s, b) => s + b.discount, 0),
  );
  const delivery =
      subtotal && !offers.some((b) => b.freeDelivery)
        ? deliveryFee(catalog.settings, zone)
        : 0,
    service = subtotal ? catalog.settings.service : 0;
  return {
    lines,
    subtotal,
    delivery,
    service,
    discount,
    total: subtotal + delivery + service - discount,
  };
}
// Retire d'un panier enregistré ce qui n'est plus commandable.
export function usable(cart: unknown, catalog: Catalog): Cart {
  try {
    quote(cart as Cart, catalog);
    return cart as Cart;
  } catch {
    return {};
  }
}
export type Order = ReturnType<typeof quote> & {
  id: string;
  restaurantName: string;
  customer: string;
  phone: string;
  address: string;
  time: number;
  // Livraison demandée pour plus tard ; sans elle, dès que possible.
  wanted?: number;
  promo?: string;
  // Avantage fidélité appliqué à cette commande.
  loyalty?: true;
  // Précision du client pour la cuisine : « sans piment ».
  note?: string;
};
export type Rider = { name: string; phone: string };
// rider : le livreur, montré au client pendant la course et à l'administrateur.
export type TrackedOrder = Order & {
  events: OrderEvent[];
  rating?: number;
  rider?: Rider;
  // Gain du livreur, envoyé à lui seul.
  pay?: number;
};
// Le quartier seul est montré tant que le livreur n'a pas pris la course.
export const zoneOf = (address: string) => address.split(" · ")[0];
