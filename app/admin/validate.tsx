"use client";
import { categories, money, type Dish } from "../../lib/core";
import type { DishRequest } from "../../lib/requests";
import Picture from "../picture";
import type { Data } from "./admin";
import type { Send } from "./forms";
import { describe } from "./options";
import { usePages } from "./pager";
export default function Validate({ data, run }: { data: Data; run: Send }) {
  const { shown, pager } = usePages(data.requests, "Pages de demandes");
  return (
    <>
      <h2>Plats à valider</h2>
      {!data.requests.length && <p>Aucune demande en attente.</p>}
      {shown.map((q) => (
        <Card
          key={q.id}
          request={q}
          dish={data.dishes.find((d) => d.id === q.dish)}
          shop={data.restaurants.find((r) => r.id === q.restaurant)?.name}
          run={run}
        />
      ))}
      {pager}
    </>
  );
}
function Card({
  request: q,
  dish,
  shop,
  run,
}: {
  request: DishRequest;
  dish?: Dish;
  shop?: string;
  run: Send;
}) {
  // Pour une modification, seuls les champs changés sont montrés.
  const changes = dish
    ? [
        ["Nom", dish.name, q.name],
        ["Prix", money(dish.price), money(q.price)],
        ["Catégorie", categories[dish.category], categories[q.category]],
        ["Description", dish.description, q.description],
        ["Choix", describe(dish.options), describe(q.options)],
      ].filter(([, before, after]) => before !== after)
    : [];
  return (
    <article>
      <div className="row">
        <Picture src={q.image || dish?.image || ""} category={q.category} />
        <div>
          <strong>{dish?.name ?? q.name}</strong>
          {shop} · {dish ? "Modification" : "Nouveau plat"}
        </div>
        {!dish && <strong>{money(q.price)}</strong>}
      </div>
      {!dish && (
        <p>
          {categories[q.category]}
          {q.description && " · " + q.description}
          {q.options.length > 0 && (
            <>
              <br />
              {describe(q.options)}
            </>
          )}
        </p>
      )}
      {changes.map(([name, before, after]) => (
        <p key={name}>
          {name} : <s>{before || "vide"}</s> → {after || "vide"}
        </p>
      ))}
      {dish && q.image && <p>Nouvelle photo, affichée ci-dessus.</p>}
      <button
        className="cta"
        aria-label={"Valider " + q.name}
        onClick={() => run({ action: "decide", id: q.id, value: true })}
      >
        Valider
      </button>
      <details>
        <summary>Refuser</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run({
              action: "decide",
              id: q.id,
              value: false,
              note: new FormData(e.currentTarget).get("note"),
            });
          }}
        >
          Motif, envoyé au restaurant
          <input name="note" aria-label="Motif" required maxLength={200} />
          <button className="ghost">Refuser ce plat</button>
        </form>
      </details>
    </article>
  );
}
