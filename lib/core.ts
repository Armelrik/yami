import type { OrderEvent } from "./flow";
export const restaurants = ["Chez Awa", "Le Maquis", "Chez Fati"];
export const categories = [
  "Tout",
  "Riz",
  "Grillades",
  "Pizza",
  "Boissons",
  "Desserts",
];
export const menu = [
  {
    name: "Riz gras au poulet",
    restaurant: 0,
    price: 2500,
    category: 1,
    rating: "4,8",
  },
  {
    name: "Poulet bicyclette",
    restaurant: 1,
    price: 4000,
    category: 2,
    rating: "4,7",
  },
  {
    name: "Attiéké poisson",
    restaurant: 2,
    price: 2000,
    category: 2,
    rating: "4,9",
  },
  {
    name: "Pizza pepperoni",
    restaurant: 1,
    price: 4500,
    category: 3,
    rating: "4,6",
  },
  {
    name: "Jus de bissap",
    restaurant: 0,
    price: 500,
    category: 4,
    rating: "4,9",
  },
  {
    name: "Gâteau au chocolat",
    restaurant: 2,
    price: 1200,
    category: 5,
    rating: "4,7",
  },
];
export type Cart = Record<number, number>;
export const money = (n: number) => n.toLocaleString("fr-FR") + " F CFA";
export type Benefit = (subtotal: number) => {
  discount: number;
  freeDelivery: boolean;
};
export function quote(cart: Cart, benefits: Benefit[] = []) {
  const lines = Object.entries(cart).map(([key, count]) => {
    const id = Number(key),
      dish = menu[id];
    if (
      !dish ||
      String(id) !== key ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > 20
    )
      throw Error("Quantité invalide");
    return { ...dish, id, count };
  });
  if (new Set(lines.map((l) => l.restaurant)).size > 1)
    throw Error("Un seul restaurant par commande");
  const subtotal = lines.reduce((s, l) => s + l.price * l.count, 0);
  const offers = benefits.map((b) => b(subtotal));
  const discount = Math.min(
    subtotal,
    offers.reduce((s, b) => s + b.discount, 0),
  );
  const delivery = subtotal && !offers.some((b) => b.freeDelivery) ? 500 : 0,
    service = subtotal ? 100 : 0;
  return {
    lines,
    subtotal,
    delivery,
    service,
    discount,
    total: subtotal + delivery + service - discount,
  };
}
export type Order = ReturnType<typeof quote> & {
  id: string;
  address: string;
  time: number;
};
export type TrackedOrder = Order & { events: OrderEvent[] };
// Vue du personnel : adresse et téléphone selon le rôle et la prise en charge.
export type StaffOrder = Omit<TrackedOrder, "address"> & {
  address?: string;
  phone?: string;
};
