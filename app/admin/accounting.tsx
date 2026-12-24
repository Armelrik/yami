"use client";
import { useEffect, useState } from "react";
import { money } from "../../lib/core";
import type { Report } from "../../lib/reports";
import { api, reason } from "../client";
const day = (at: number) => new Date(at).toISOString().slice(0, 10);
const presets = () => {
  const now = Date.now(),
    today = day(now);
  return {
    "Aujourd’hui": [today, today],
    "7 jours": [day(now - 6 * 86400000), today],
    "Ce mois": [today.slice(0, 8) + "01", today],
  };
};
export default function Accounting() {
  const [[from, to], pick] = useState(() => presets()["Aujourd’hui"]),
    [data, setData] = useState<Report>(),
    [error, warn] = useState("");
  useEffect(() => {
    let live = true;
    setData(undefined);
    warn("");
    api(undefined, "GET", `/api/report?du=${from}&au=${to}`)
      .then((d) => live && setData(d))
      .catch((e) => live && warn(reason(e) ?? "Comptes indisponibles."));
    return () => {
      live = false;
    };
  }, [from, to]);
  const count = (n: number) => `${n} commande${n > 1 ? "s" : ""}`;
  return (
    <>
      <h2>Comptes</h2>
      <div className="tabs">
        {Object.entries(presets()).map(([name, range]) => (
          <button
            key={name}
            aria-pressed={range[0] === from && range[1] === to}
            className={range[0] === from && range[1] === to ? "active" : ""}
            onClick={() => pick(range)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="hours">
        <div>
          Du
          <input
            type="date"
            aria-label="Du"
            value={from}
            onChange={(e) => e.target.value && pick([e.target.value, to])}
          />
        </div>
        <div>
          Au
          <input
            type="date"
            aria-label="Au"
            value={to}
            onChange={(e) => e.target.value && pick([from, e.target.value])}
          />
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p>Chargement…</p>}
      {data && !data.total.orders && <p>Aucune livraison sur cette période.</p>}
      {data && data.total.orders > 0 && (
        <>
          <div className="totals">
            {Object.entries({
              "Commandes livrées": data.total.orders,
              Plats: money(data.total.dishes),
              Livraison: money(data.total.delivery),
              Service: money(data.total.service),
              Réductions: money(-data.total.discount || 0),
              Encaissé: money(data.total.cash),
            }).map(([label, value]) => (
              <div key={label}>
                {label}
                <span>{value}</span>
              </div>
            ))}
          </div>
          <h3>Espèces encaissées par livreur</h3>
          {data.couriers.map((c) => (
            <article key={c.name}>
              <div className="row">
                <div>
                  <strong>{c.name}</strong>
                  {count(c.orders)}
                </div>
                <strong>{money(c.cash)}</strong>
              </div>
            </article>
          ))}
          <h3>À verser par restaurant</h3>
          {data.restaurants.map((r, i) => (
            <article key={i}>
              <div className="row">
                <div>
                  <strong>{r.name}</strong>
                  {count(r.orders)} · plats {money(r.dishes)}
                  {r.commission > 0 && ` · commission ${money(r.commission)}`}
                </div>
                <strong>{money(r.dishes - r.commission)}</strong>
              </div>
            </article>
          ))}
          <p>
            Prix des plats moins la commission. Yami prend les réductions à sa
            charge.
          </p>
          <div className="totals">
            <div>
              À verser aux restaurants
              <span>{money(data.total.dishes - data.total.commission)}</span>
            </div>
            <div>
              Reste à Yami
              <span>
                {money(
                  data.total.cash - data.total.dishes + data.total.commission,
                )}
              </span>
            </div>
          </div>
          <p>Avant la rémunération des livreurs.</p>
        </>
      )}
    </>
  );
}
