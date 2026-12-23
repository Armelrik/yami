"use client";
import { Star } from "lucide-react";
import { useState } from "react";
import type { Review } from "../lib/core";
import { useSend } from "./account";
export const Stars = ({ value }: { value: number }) => (
  <span className="stars" role="img" aria-label={value + " étoiles sur 5"}>
    {[1, 2, 3, 4, 5].map((n) => (
      <Star key={n} className={n <= value ? "on" : ""} />
    ))}
  </span>
);
export function ReviewForm({ id, done }: { id: string; done: () => void }) {
  const [rating, rate] = useState(0);
  const { send, busy, alert } = useSend("/api/reviews");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const comment = new FormData(e.currentTarget).get("comment");
        if (await send({ id, rating, comment })) done();
      }}
    >
      <strong>Votre avis</strong>
      <div className="stars pick">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={n + (n > 1 ? " étoiles" : " étoile")}
            aria-pressed={rating === n}
            onClick={() => rate(n)}
          >
            <Star className={n <= rating ? "on" : ""} />
          </button>
        ))}
      </div>
      {rating > 0 && (
        <>
          <textarea
            name="comment"
            aria-label="Commentaire"
            placeholder="Commentaire facultatif"
            rows={3}
            maxLength={500}
          />
          <small>Publié sans votre nom.</small>
          <button className="cta" disabled={busy}>
            Publier mon avis
          </button>
        </>
      )}
      {alert}
    </form>
  );
}
export function ReviewList({ reviews }: { reviews: Review[] }) {
  if (!reviews.length) return null;
  return (
    <div className="reviews">
      <h2>Avis des clients</h2>
      {reviews.map((r) => (
        <article key={r.at + r.comment}>
          <Stars value={r.rating} />
          <small>
            {new Date(r.at).toLocaleDateString("fr-FR", { timeZone: "UTC" })}
          </small>
          <p>{r.comment}</p>
        </article>
      ))}
    </div>
  );
}
