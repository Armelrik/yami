"use client";
import { useState } from "react";
import { categories, money, type Dish, type Restaurant } from "../../lib/core";
import type { DishRequest } from "../../lib/requests";
import Picture from "../picture";
import { DishForm, type Send } from "./forms";
import { usePages } from "./pager";
// Avec requests, la vue est celle du restaurant : ses envois sont à valider.
export default function Dishes({
  shop,
  dishes,
  requests,
  run,
}: {
  shop: Restaurant;
  requests?: DishRequest[];
  dishes: Dish[];
  run: Send;
}) {
  const [editing, edit] = useState(""),
    [only, filter] = useState(0);
  const used = categories.flatMap((_, i) =>
    dishes.some((d) => d.category === i) ? [i] : [],
  );
  const sorted = dishes
    .filter((d) => !only || d.category === only)
    .sort((a, b) => a.category - b.category);
  const { shown, pager, turn } = usePages(sorted, "Pages de plats");
  return (
    <>
      <div className="head">
        <select
          aria-label="Filtrer par catégorie"
          value={only}
          onChange={(e) => {
            filter(Number(e.target.value));
            turn(1);
          }}
        >
          <option value={0}>Toutes les catégories ({dishes.length})</option>
          {used.map((i) => (
            <option key={i} value={i}>
              {categories[i]} ({dishes.filter((d) => d.category === i).length})
            </option>
          ))}
        </select>
        <button
          className="ghost"
          onClick={() => edit(editing === "new" ? "" : "new")}
        >
          {editing === "new" ? "Fermer" : "Ajouter un plat"}
        </button>
      </div>
      {requests && <Requests requests={requests} dishes={dishes} run={run} />}
      {editing === "new" && (
        <div className="card">
          <DishForm restaurant={shop.id} run={run} done={() => edit("")} />
        </div>
      )}
      {shown.map((d, i) => (
        <div key={d.id}>
          {d.category !== shown[i - 1]?.category && (
            <h3>{categories[d.category]}</h3>
          )}
          <article>
            <div className="row">
              <Picture src={d.image} category={d.category} />
              <div>
                <strong>{d.name}</strong>
                {money(d.price)}
              </div>
              <button
                role="switch"
                aria-checked={d.available}
                aria-label={"Disponibilité de " + d.name}
                className="ghost switch"
                onClick={() =>
                  run({ action: "available", id: d.id, value: !d.available })
                }
              >
                {d.available ? "Disponible" : "Épuisé"}
              </button>
              {requests?.some((q) => q.dish === d.id) ? (
                <span>Demande en cours</span>
              ) : (
                <button
                  className="ghost"
                  aria-label={"Modifier " + d.name}
                  onClick={() => edit(editing === d.id ? "" : d.id)}
                >
                  {editing === d.id ? "Fermer" : "Modifier"}
                </button>
              )}
            </div>
            {editing === d.id && (
              <>
                <DishForm
                  value={d}
                  restaurant={shop.id}
                  run={run}
                  done={() => edit("")}
                />
                {!requests && (
                  <button
                    className="ghost"
                    onClick={() => {
                      if (confirm(`Retirer « ${d.name} » du site ?`))
                        run({ action: "archive", kind: "dish", id: d.id });
                    }}
                  >
                    Retirer du site
                  </button>
                )}
              </>
            )}
          </article>
        </div>
      ))}
      {!dishes.length && <p>Aucun plat pour le moment.</p>}
      {pager}
    </>
  );
}
// Envois du restaurant, en attente ou refusés avec leur motif.
function Requests({
  requests,
  dishes,
  run,
}: {
  requests: DishRequest[];
  dishes: Dish[];
  run: Send;
}) {
  const [editing, edit] = useState("");
  const { shown, pager } = usePages(
    [...requests].sort((a, b) => Number(b.refused) - Number(a.refused)),
    "Pages de demandes",
  );
  return (
    <>
      <p>
        Yami valide chaque nouveau plat et chaque modification avant leur
        publication. Un plat terminé se passe en « Épuisé » tout de suite.
      </p>
      {requests.length > 0 && <h3>Demandes envoyées</h3>}
      {shown.map((q) => {
        const dish = dishes.find((d) => d.id === q.dish);
        return (
          <article key={q.id}>
            <div className="row">
              <Picture
                src={q.image || dish?.image || ""}
                category={q.category}
              />
              <div>
                <strong>{q.name}</strong>
                {money(q.price)} · {dish ? "Modification" : "Nouveau plat"}
              </div>
              <span>{q.refused ? "Refusé" : "En attente"}</span>
            </div>
            {q.refused && <p role="status">Motif : {q.note}</p>}
            <div className="actions">
              <button
                className="ghost"
                onClick={() => edit(editing === q.id ? "" : q.id)}
              >
                {editing === q.id ? "Fermer" : "Corriger"}
              </button>
              <button
                className="ghost"
                onClick={() => {
                  if (confirm(`Supprimer la demande « ${q.name} » ?`))
                    run({ action: "withdraw", id: q.id });
                }}
              >
                Supprimer
              </button>
            </div>
            {editing === q.id && (
              <DishForm
                value={{ ...q, id: q.dish }}
                request={q.id}
                restaurant={q.restaurant}
                run={run}
                done={() => edit("")}
              />
            )}
          </article>
        );
      })}
      {pager}
    </>
  );
}
