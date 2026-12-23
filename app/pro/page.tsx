"use client";
import { useState } from "react";
import { money, restaurants, type StaffOrder } from "../../lib/core";
import { current, labels, nextMoves, type Status } from "../../lib/flow";
import AccountBox, { useAccount, type Me } from "../account";
import { api, usePolling } from "../client";
const views = [...restaurants, "Livreur"];
export default function Pro() {
  const [me, setMe] = useAccount();
  return (
    <>
      <header>
        <div className="bar">
          <a className="brand" href="/">
            <img src="/yami.svg" alt="Yami, retour au site" />
          </a>
          Espace pro{me === null && " · Démo"}
        </div>
      </header>
      <main className="pro">
        {me && <AccountBox me={me} onChange={setMe} />}
        {me === undefined ? (
          <p>Chargement…</p>
        ) : me?.role === "client" ? (
          <p>Cet espace est réservé aux restaurants et aux livreurs.</p>
        ) : (
          <Board key={me?.phone ?? "demo"} me={me} />
        )}
        {me === null && (
          <details>
            <summary>Connexion du personnel</summary>
            <AccountBox me={me} onChange={setMe} />
          </details>
        )}
      </main>
    </>
  );
}
function Board({ me }: { me: Me | null }) {
  const [view, pick] = useState(
      me?.role === "courier" ? restaurants.length : (me?.restaurant ?? 0),
    ),
    [orders, list] = useState<StaffOrder[]>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const courier = view === restaurants.length,
    role = courier ? "courier" : "kitchen";
  const { refresh, offline } = usePolling<StaffOrder>(
    true,
    list,
    "/api/orders?vue=pro",
  );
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
    .sort((a, b) => a.time - b.time);
  return (
    <>
      {!me && (
        <>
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
        </>
      )}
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
          {courier && <p>À récupérer : {restaurants[o.lines[0].restaurant]}</p>}
          {o.lines.map((l) => (
            <div key={l.id}>
              {l.count} × {l.name}
            </div>
          ))}
          {courier && (
            <p>
              {o.address}
              {o.phone && (
                <>
                  <br />
                  <a href={"tel:" + o.phone}>{o.phone}</a>
                </>
              )}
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
    </>
  );
}
