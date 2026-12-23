import type { Review } from "./core";
import { query } from "./db";
// Une seule note par commande ; l'appelant vérifie qu'elle est livrée.
export async function addReview(
  order: string,
  restaurant: string,
  rating: number,
  comment: string,
) {
  const rows = await query(
    "INSERT INTO reviews(order_id,restaurant,rating,comment,created) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING order_id",
    [order, restaurant, rating, comment, Date.now()],
  );
  return rows.length > 0;
}
export async function publicReviews(restaurant: string): Promise<Review[]> {
  const rows = await query(
    "SELECT rating,comment,created FROM reviews WHERE restaurant=$1 AND hidden=0 AND comment<>'' ORDER BY created DESC LIMIT 20",
    [restaurant],
  );
  return rows.map((r) => ({
    rating: Number(r.rating),
    comment: String(r.comment),
    at: Number(r.created),
  }));
}
export async function allReviews() {
  const rows = await query(
    "SELECT v.*,r.name FROM reviews v JOIN restaurants r ON r.id=v.restaurant ORDER BY v.created DESC LIMIT 100",
  );
  return rows.map((r) => ({
    id: String(r.order_id),
    restaurantName: String(r.name),
    rating: Number(r.rating),
    comment: String(r.comment),
    at: Number(r.created),
    hidden: Number(r.hidden) === 1,
  }));
}
// Masque le commentaire seulement : la note reste dans la moyenne.
export const hideReview = (id: string, hidden: boolean) =>
  query("UPDATE reviews SET hidden=$1 WHERE order_id=$2", [Number(hidden), id]);
