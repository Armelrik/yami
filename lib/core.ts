import type { OrderEvent } from "./flow";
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
  open: boolean;
};
export type Dish = {
  id: string;
  restaurant: string;
  name: string;
  price: number;
  category: number;
  image: string;
  description: string;
  available: boolean;
};
export type Settings = {
  delivery: number;
  service: number;
  eta: string;
  zones: string[];
  editor: string;
  phone: string;
  email: string;
  address: string;
};
export const defaults: Settings = {
  delivery: 500,
  service: 100,
  eta: "",
  zones: [
    "Ouaga 2000",
    "Koulouba",
    "Zone du Bois",
    "Patte d’Oie",
    "Gounghin",
    "Dassasgho",
  ],
  editor: "",
  phone: "",
  email: "",
  address: "",
};
export type Catalog = {
  restaurants: Restaurant[];
  dishes: Dish[];
  settings: Settings;
};
export type Cart = Record<string, number>;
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
export function quote(cart: Cart, catalog: Catalog, benefits: Benefit[] = []) {
  const lines = Object.entries(cart).map(([id, count]) => {
    const dish = catalog.dishes.find((d) => d.id === id);
    if (!dish?.available) throw Error("Plat indisponible");
    if (!Number.isInteger(count) || count < 1 || count > 20)
      throw Error("Quantité invalide");
    const { name, price, image, restaurant, category } = dish;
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
        ? catalog.settings.delivery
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
};
export type TrackedOrder = Order & { events: OrderEvent[] };
// Le quartier seul est montré tant que le livreur n'a pas pris la course.
export const zoneOf = (address: string) => address.split(" · ")[0];
