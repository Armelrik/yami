"use client";
import { useRef } from "react";
import { money } from "../../lib/core";
import type { Earnings } from "../../lib/earnings";
import { usePeriod } from "../admin/period";
import { Figures } from "../admin/statistics";
import Payments from "./payments";
// Ventes, commission et versements du restaurant connecté.
export default function Mine() {
  const { data, period } = usePeriod<Earnings>("7 jours", "restaurant"),
    // Les versements ne dépendent pas de la période : ils restent affichés.
    last = useRef(data);
  if (data) last.current = data;
  return (
    <>
      {last.current && (
        <Payments
          title="Versements de Yami"
          due="Dû depuis le début"
          paid="Déjà versé"
          left="À recevoir"
          data={last.current}
        />
      )}
      <h3>Par période</h3>
      {period}
      {data && <Sales data={data} />}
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
