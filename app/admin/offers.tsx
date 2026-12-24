"use client";
import { useState } from "react";
import { money, promoLabel, type Promo, type Review } from "../../lib/core";
import { Stars } from "../reviews";
import { usePages } from "./pager";
type Send = (body: object) => Promise<any>;
export function Promos({ promos, run }: { promos: Promo[]; run: Send }) {
  const [kind, pick] = useState<Promo["kind"]>("percent");
  const { shown, pager } = usePages(promos, "Pages de codes");
  return (
    <>
      <h2>Codes promo</h2>
      {shown.map((p) => (
        <article key={p.code}>
          <div className="row">
            <div>
              <strong>{p.code}</strong>
              {promoLabel(p)}
              {p.minimum > 0 && " dès " + money(p.minimum)}
              <br />
              {p.used} utilisation{p.used > 1 && "s"}
              {p.limit !== null && " sur " + p.limit}
              {p.expires !== null &&
                " · jusqu’au " +
                  new Date(p.expires).toLocaleDateString("fr-FR", {
                    timeZone: "UTC",
                  })}
            </div>
            <button
              role="switch"
              aria-checked={p.active}
              aria-label={p.code}
              className="ghost switch"
              onClick={() =>
                run({ action: "promo-active", code: p.code, value: !p.active })
              }
            >
              {p.active ? "Actif" : "Arrêté"}
            </button>
          </div>
        </article>
      ))}
      {pager}
      {!promos.length && <p>Aucun code pour le moment.</p>}
      <h3 style={{ marginTop: "1.5rem" }}>Créer un code</h3>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = new FormData(form);
          const result = await run({
            action: "promo",
            code: f.get("code"),
            kind,
            value: Number(f.get("value")),
            minimum: Number(f.get("minimum")),
            limit: f.get("limit") ? Number(f.get("limit")) : null,
            expires: f.get("expires"),
          });
          if (result) form.reset();
        }}
      >
        Code
        <input
          name="code"
          aria-label="Code"
          placeholder="BIENVENUE"
          pattern="[A-Za-z0-9]{3,20}"
          title="3 à 20 lettres sans accent ou chiffres"
          required
        />
        Avantage
        <select
          aria-label="Avantage"
          value={kind}
          onChange={(e) => pick(e.target.value as Promo["kind"])}
        >
          <option value="percent">Pourcentage sur les plats</option>
          <option value="amount">Montant en F CFA</option>
          <option value="delivery">Livraison offerte</option>
        </select>
        {kind !== "delivery" && (
          <>
            {kind === "percent" ? "Pourcentage" : "Montant (F CFA)"}
            <input
              name="value"
              aria-label="Valeur"
              type="number"
              min={1}
              max={kind === "percent" ? 100 : 1000000}
              required
            />
          </>
        )}
        Minimum de plats (F CFA)
        <input
          name="minimum"
          aria-label="Minimum"
          type="number"
          min={0}
          max={1000000}
          defaultValue={0}
          required
        />
        Nombre total d’utilisations, vide si illimité
        <input name="limit" aria-label="Limite" type="number" min={1} />
        Dernier jour, vide si sans fin
        <input name="expires" aria-label="Dernier jour" type="date" />
        <button className="cta">Créer le code</button>
      </form>
      <p>Chaque numéro de téléphone peut utiliser un code une seule fois.</p>
    </>
  );
}
export type AdminReview = Review & {
  id: string;
  restaurantName: string;
  hidden: boolean;
};
export function Reviews({
  reviews,
  run,
}: {
  reviews: AdminReview[];
  run: Send;
}) {
  const { shown, pager } = usePages(reviews, "Pages d’avis");
  return (
    <>
      <h2>Avis des clients</h2>
      <p>
        Masquer retire le commentaire du site. La note reste dans la moyenne.
      </p>
      {shown.map((r) => (
        <article key={r.id}>
          <Stars value={r.rating} />
          <small>
            {new Date(r.at).toLocaleDateString("fr-FR")} · {r.restaurantName} ·
            #{r.id.slice(0, 6)}
          </small>
          {r.comment ? (
            <>
              <p>{r.comment}</p>
              <button
                className="ghost"
                onClick={() =>
                  run({ action: "review", id: r.id, value: !r.hidden })
                }
              >
                {r.hidden ? "Masqué · Réafficher" : "Masquer le commentaire"}
              </button>
            </>
          ) : (
            <p>Sans commentaire.</p>
          )}
        </article>
      ))}
      {pager}
      {!reviews.length && <p>Aucun avis pour le moment.</p>}
    </>
  );
}
