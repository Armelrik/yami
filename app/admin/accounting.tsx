"use client";
import { money } from "../../lib/core";
import type { Report } from "../../lib/reports";
import { usePeriod } from "./period";
export default function Accounting() {
  const { data, period } = usePeriod<Report>("Aujourd’hui");
  const count = (n: number) => `${n} commande${n > 1 ? "s" : ""}`;
  return (
    <>
      <h2>Comptes</h2>
      {period}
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
                  {c.pay > 0 && ` · gagné ${money(c.pay)}`}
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
              Gagné par les livreurs
              <span>{money(data.total.pay)}</span>
            </div>
            <div>
              Reste à Yami
              <span>
                {money(
                  data.total.cash -
                    data.total.dishes +
                    data.total.commission -
                    data.total.pay,
                )}
              </span>
            </div>
          </div>
        </>
      )}
    </>
  );
}
