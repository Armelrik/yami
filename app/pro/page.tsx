"use client";
import { useState } from "react";
import { money, restaurants, type TrackedOrder } from "../../lib/core";
import { current, labels, nextMoves, type Status } from "../../lib/flow";
import { api, usePolling } from "../client";
const views = [...restaurants, "Livreur"];
export default function Pro() {
  const [view, pick] = useState(0),
    [orders, list] = useState<TrackedOrder[]>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const courier = view === restaurants.length,
    role = courier ? "courier" : "kitchen";
  const { refresh, offline } = usePolling(true, list);
  async function move(id: string, status: Status) {
    wait(true);
    warn("");
    try {
      await api({ id, status, restaurant: view }, "PATCH");
    } catch {
      warn("Action refusée : la commande a peut-être déjà évolué.");
    } finally {
      await refresh();
      wait(false);
    }
  }
  const todo = (orders ?? [])
    .filter(
      (o) =>
        (courier || o.lines[0].restaurant === view) &&
        nextMoves(current(o.events), role).length,
    )
    .reverse();
  return (
    <>
      <header>
        <div className="bar">
          <a className="brand" href="/">
            <img src="/yami.svg" alt="Yami, retour au site" />
          </a>
          Espace pro · Démo
        </div>
      </header>
      <main className="pro">
        <p>
          Simulation limitée aux commandes passées depuis ce navigateur.
          Choisissez un restaurant ou le livreur.
        </p>
        <div className="tabs">
          {views.map((name, i) => (
            <button
              key={name}
              className={view === i ? "active" : ""}
              aria-pressed={view === i}
              onClick={() => {
                pick(i);
                warn("");
              }}
            >
              {name}
            </button>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
        {offline && (
          <p role="alert">Commandes indisponibles. Nouvel essai en cours.</p>
        )}
        {todo.map((o) => (
          <article key={o.id}>
            <strong>
              {labels[current(o.events)]} · #{o.id.slice(0, 6)}
            </strong>
            <small>{new Date(o.time).toLocaleString("fr-FR")}</small>
            {courier && (
              <p>À récupérer : {restaurants[o.lines[0].restaurant]}</p>
            )}
            {o.lines.map((l) => (
              <div key={l.id}>
                {l.count} × {l.name}
              </div>
            ))}
            {courier && (
              <p>
                {o.address}
                <br />À encaisser : {money(o.total)}
              </p>
            )}
            <div className="actions">
              {nextMoves(current(o.events), role).map((m) => (
                <button
                  key={m.to}
                  className={m.to === "refusee" ? "ghost" : "cta"}
                  disabled={busy}
                  onClick={() => move(o.id, m.to)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </article>
        ))}
        {!todo.length && (
          <p>
            {orders ? "Aucune commande à traiter." : !offline && "Chargement…"}
          </p>
        )}
      </main>
    </>
  );
}
