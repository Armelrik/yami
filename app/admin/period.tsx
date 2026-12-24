"use client";
import { useEffect, useState } from "react";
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
// Choix de la période et chargement des chiffres correspondants.
export function usePeriod<T>(
  start: keyof ReturnType<typeof presets>,
  view = "",
) {
  const [[from, to], pick] = useState(() => presets()[start]),
    [data, setData] = useState<T>(),
    [error, warn] = useState("");
  useEffect(() => {
    let live = true;
    setData(undefined);
    warn("");
    api(undefined, "GET", `/api/report?du=${from}&au=${to}&vue=${view}`)
      .then((d) => live && setData(d))
      .catch((e) => live && warn(reason(e) ?? "Chiffres indisponibles."));
    return () => {
      live = false;
    };
  }, [from, to, view]);
  const period = (
    <>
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
    </>
  );
  return { data, period };
}
