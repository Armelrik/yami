"use client";
import { useState } from "react";
import { money, normalize, type TrackedOrder } from "../../lib/core";
import { current, hour, isActive, labels } from "../../lib/flow";
import { usePolling } from "../client";
import { usePages } from "./pager";
// Commandes closes : livrées, refusées ou annulées.
export default function History() {
  const [orders, list] = useState<TrackedOrder[]>(),
    [query, search] = useState("");
  const { offline } = usePolling<TrackedOrder>(
    true,
    list,
    "/api/orders?vue=pro",
  );
  const closed = (orders ?? []).filter(
    (o) =>
      !isActive(current(o.events)) &&
      normalize(
        [o.id.slice(0, 6), o.restaurantName, o.customer, o.phone].join(" "),
      ).includes(normalize(query.trim().replace(/^#/, ""))),
  );
  const { shown, pager, turn } = usePages(closed, "Pages de commandes");
  return (
    <>
      <h2>Historique</h2>
      <input
        className="find"
        type="search"
        aria-label="Rechercher une commande"
        placeholder="Numéro, restaurant, client ou téléphone"
        value={query}
        onChange={(e) => {
          search(e.target.value);
          turn(1);
        }}
      />
      {offline && <p role="alert">Commandes indisponibles.</p>}
      {shown.map((o) => (
        <details key={o.id}>
          <summary>
            {labels[current(o.events)]} · #{o.id.slice(0, 6)} · {money(o.total)}
          </summary>
          <p>
            {new Date(o.time).toLocaleString("fr-FR")} · {o.restaurantName}
            {o.wanted && " · pour " + hour(o.wanted)}
            <br />
            {o.lines.map((l) => `${l.count} × ${l.name}`).join(", ")}
            <br />
            {o.customer} {o.phone && <a href={"tel:" + o.phone}>{o.phone}</a>}
            <br />
            {o.address}
            {o.rider && (
              <>
                <br />
                Livreur : {o.rider.name}{" "}
                <a href={"tel:" + o.rider.phone}>{o.rider.phone}</a>
              </>
            )}
            {o.loyalty && (
              <>
                <br />
                Avantage fidélité
                {o.discount > 0 && " · −" + money(o.discount)}
              </>
            )}
            {o.promo && (
              <>
                <br />
                Code {o.promo}
                {o.discount > 0 && " · −" + money(o.discount)}
              </>
            )}
          </p>
        </details>
      ))}
      {orders && !closed.length && (
        <p>
          {query
            ? "Aucun résultat."
            : "Aucune commande terminée pour le moment."}
        </p>
      )}
      {pager}
      <p>La recherche porte sur les 100 dernières commandes.</p>
    </>
  );
}
