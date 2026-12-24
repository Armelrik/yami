"use client";
import { useState } from "react";
import { money } from "../../lib/core";
import type { Stats } from "../../lib/stats";
import { usePages } from "./pager";
import { usePeriod } from "./period";
const count = (n: number) => `${n} commande${n > 1 ? "s" : ""}`;
export default function Statistics() {
  const { data, period } = usePeriod<Stats>("7 jours", "stats");
  return (
    <>
      <h2>Statistiques</h2>
      {period}
      {data && !data.orders && !data.lost && (
        <p>Aucune commande sur cette période.</p>
      )}
      {data && data.orders + data.lost > 0 && <Figures data={data} />}
    </>
  );
}
export function Figures({ data, own }: { data: Stats; own?: boolean }) {
  const { shown, pager } = usePages(data.dishes, "Pages de plats vendus");
  return (
    <>
      <div className="totals">
        <div>
          Refusées ou annulées
          <span>{data.lost}</span>
        </div>
        <div>
          Commandes passées
          <span>{data.orders}</span>
        </div>
      </div>
      {data.orders > 0 && (
        <>
          <h3>Heures de pointe</h3>
          <Hours hours={data.hours} />
          <h3>Plats les plus vendus</h3>
          {shown.map((d, i) => (
            <article key={i}>
              <div className="row">
                <div>
                  <strong>{d.name}</strong>
                  {!own && d.restaurant + " · "}
                  {money(d.sum)}
                </div>
                <strong>{d.count}</strong>
              </div>
            </article>
          ))}
          {pager}
        </>
      )}
      {data.shops.length > 0 && <Kitchens shops={data.shops} own={own} />}
    </>
  );
}
function Kitchens({ shops, own }: { shops: Stats["shops"]; own?: boolean }) {
  const { shown, pager } = usePages(shops, "Pages de restaurants");
  return (
    <>
      <h3>Temps de préparation moyen</h3>
      {shown.map((r, i) => (
        <article key={i}>
          <div className="row">
            <div>
              <strong>{r.name}</strong>
              Sur {count(r.orders)}
            </div>
            <strong>{r.minutes || "< 1"} min</strong>
          </div>
        </article>
      ))}
      {pager}
      <p>
        De l’acceptation à « Marquer prête »
        {!own && ", du plus long au plus court"}.
      </p>
    </>
  );
}
// Commandes selon l'heure ; de 6 h à minuit, plus tôt s'il y en a la nuit.
function Hours({ hours }: { hours: number[] }) {
  const first = Math.min(
      6,
      hours.findIndex((n) => n > 0),
    ),
    top = Math.max(...hours),
    peak = hours.indexOf(top);
  const [seen, look] = useState<number>();
  const at = seen ?? peak;
  const list = hours.map((n, h) => ({ n, h })).slice(first);
  return (
    <>
      <p aria-live="polite">
        {seen === undefined && "Au plus fort : "}
        {`${at} h – ${at + 1} h · ${count(hours[at])}`}
      </p>
      <div
        className="bars"
        role="group"
        aria-label="Commandes par heure"
        onMouseLeave={() => look(undefined)}
      >
        {list.map(({ n, h }) => (
          <button
            key={h}
            type="button"
            aria-label={`${h} h, ${count(n)}`}
            onMouseEnter={() => look(h)}
            onFocus={() => look(h)}
            onBlur={() => look(undefined)}
            onClick={() => look(h)}
          >
            <i
              className={h === at ? "on" : ""}
              style={{ height: (n / top) * 100 + "%" }}
            />
            <span>{h % 3 === 0 && h + " h"}</span>
          </button>
        ))}
      </div>
      <details>
        <summary>Voir les chiffres</summary>
        <table>
          <tbody>
            {list
              .filter(({ n }) => n)
              .map(({ n, h }) => (
                <tr key={h}>
                  <th scope="row">
                    {h} h – {h + 1} h
                  </th>
                  <td>{count(n)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
