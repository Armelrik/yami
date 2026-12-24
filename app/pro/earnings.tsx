"use client";
import { useRef } from "react";
import { money } from "../../lib/core";
import type { Earnings } from "../../lib/earnings";
import { usePages } from "../admin/pager";
import { usePeriod } from "../admin/period";
import { Figures } from "../admin/statistics";
// Ventes, commission et versements du restaurant connecté.
export default function Mine() {
  const { data, period } = usePeriod<Earnings>("7 jours", "restaurant"),
    // Les versements ne dépendent pas de la période : ils restent affichés.
    last = useRef(data);
  if (data) last.current = data;
  return (
    <>
      {last.current && <Payments data={last.current} />}
      <h3>Par période</h3>
      {period}
      {data && <Sales data={data} />}
    </>
  );
}
function Payments({ data }: { data: Earnings }) {
  const { shown, pager } = usePages(data.payments, "Pages de versements");
  return (
    <>
      <h3>Versements de Yami</h3>
      <div className="totals">
        <div>
          Dû depuis le début
          <span>{money(data.due)}</span>
        </div>
        <div>
          Déjà versé
          <span>{money(data.paid)}</span>
        </div>
        <div>
          À recevoir
          <span>{money(data.due - data.paid)}</span>
        </div>
      </div>
      {shown.map((p) => (
        <article key={p.at}>
          <div className="row">
            <div>{new Date(p.at).toLocaleString("fr-FR")}</div>
            <strong>{money(p.amount)}</strong>
          </div>
        </article>
      ))}
      {pager}
    </>
  );
}
function Sales({ data }: { data: Earnings }) {
  const { stats } = data;
  return (
    <>
      <h3>Ventes livrées</h3>
      <div className="totals">
        {Object.entries({
          "Commandes livrées": data.orders,
          Plats: money(data.dishes),
          "Commission Yami": money(-data.commission || 0),
          "Pour vous": money(data.dishes - data.commission),
        }).map(([label, value]) => (
          <div key={label}>
            {label}
            <span>{value}</span>
          </div>
        ))}
      </div>
      <p>
        Taux de commission actuel : {(data.rate / 100).toLocaleString("fr-FR")}{" "}
        %. Il s’applique au prix des plats, suppléments compris, au moment de la
        commande.
      </p>
      {stats.orders + stats.lost > 0 && (
        <>
          <h3>Commandes reçues</h3>
          <Figures data={stats} own />
        </>
      )}
    </>
  );
}
