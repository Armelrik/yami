"use client";
import { useEffect, useState } from "react";
import { money, normalize } from "../../lib/core";
import type { Balance, Kind, Settlement } from "../../lib/settlements";
import { useSend } from "../account";
import { api } from "../client";
import { usePages } from "./pager";
const words = {
  courier: {
    tab: "Livreurs",
    left: "À remettre",
    due: "Encaissé",
    settled: "remis",
    act: "Enregistrer une remise",
  },
  restaurant: {
    tab: "Restaurants",
    left: "À verser",
    due: "Dû",
    settled: "versé",
    act: "Enregistrer un versement",
  },
};
const kinds: Kind[] = ["courier", "restaurant"];
export default function Balances() {
  const [data, setData] = useState<{
      balances: Balance[];
      moves: Settlement[];
    }>(),
    [failed, fail] = useState(false),
    [kind, pick] = useState<Kind>("courier"),
    [query, search] = useState("");
  const { send, busy, alert } = useSend("/api/settlements");
  const load = () =>
    api(undefined, "GET", "/api/settlements")
      .then((d) => {
        setData(d);
        fail(false);
      })
      .catch(() => fail(true));
  useEffect(() => {
    load();
  }, []);
  const run = async (body: object) => {
    const result = await send(body);
    await load();
    return result;
  };
  const all = (data?.balances ?? []).filter((b) => b.kind === kind),
    moves = (data?.moves ?? []).filter((m) => m.kind === kind);
  const list = usePages(
      all.filter((b) => normalize(b.name).includes(normalize(query.trim()))),
      "Pages des soldes",
    ),
    past = usePages(moves, "Pages des mouvements");
  const w = words[kind];
  return (
    <fieldset disabled={busy}>
      <h2>Soldes</h2>
      <div className="tabs">
        {kinds.map((k) => (
          <button
            key={k}
            aria-pressed={kind === k}
            className={kind === k ? "active" : ""}
            onClick={() => {
              pick(k);
              search("");
              list.turn(1);
              past.turn(1);
            }}
          >
            {words[k].tab}
          </button>
        ))}
      </div>
      <p>
        {w.left} au total :{" "}
        <strong>{money(all.reduce((s, b) => s + b.due - b.settled, 0))}</strong>
      </p>
      <input
        className="find"
        type="search"
        aria-label="Rechercher un solde"
        placeholder={kind === "courier" ? "Numéro du livreur" : "Restaurant"}
        value={query}
        onChange={(e) => {
          search(e.target.value);
          list.turn(1);
        }}
      />
      {alert}
      {failed && <p role="alert">Soldes indisponibles.</p>}
      {list.shown.map((b) => (
        <article key={b.id}>
          <div className="row">
            <div>
              <strong>{b.name}</strong>
              {w.due} {money(b.due + b.kept)} ·{" "}
              {b.kept > 0 && `gagné ${money(b.kept)} · `}
              {w.settled} {money(b.settled)}
            </div>
            <strong>{money(b.due - b.settled)}</strong>
          </div>
          {b.due > b.settled && (
            // Se referme après l'enregistrement, contre un second appui.
            <details key={b.settled}>
              <summary>{w.act}</summary>
              <SettleForm balance={b} run={run} />
            </details>
          )}
        </article>
      ))}
      {data && !list.shown.length && (
        <p>{query ? "Aucun résultat." : "Aucune livraison pour le moment."}</p>
      )}
      {list.pager}
      {moves.length > 0 && <h3>Derniers mouvements</h3>}
      {past.shown.map((m) => (
        <article key={m.id}>
          <div className="row">
            <div>
              <strong>
                {m.name} · {money(m.amount)}
              </strong>
              {new Date(m.at).toLocaleString("fr-FR")}
              {m.note && " · " + m.note}
            </div>
            {m.cancelled ? (
              "Annulé"
            ) : (
              <button
                className="ghost"
                onClick={() => {
                  if (confirm(`Annuler ${money(m.amount)} pour ${m.name} ?`))
                    run({ id: m.id, cancel: true });
                }}
              >
                Annuler
              </button>
            )}
          </div>
        </article>
      ))}
      {past.pager}
    </fieldset>
  );
}
function SettleForm({
  balance: b,
  run,
}: {
  balance: Balance;
  run: (body: object) => Promise<any>;
}) {
  // Le même identifiant sert aux nouveaux essais de ce formulaire.
  const [id] = useState(() => crypto.randomUUID());
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        run({
          id,
          kind: b.kind,
          target: b.id,
          amount: Number(f.get("amount")),
          note: f.get("note"),
        });
      }}
    >
      Montant (F CFA)
      <input
        name="amount"
        aria-label="Montant"
        type="number"
        min={1}
        max={b.due - b.settled}
        required
        defaultValue={b.due - b.settled}
      />
      Note, facultative
      <input name="note" aria-label="Note" maxLength={100} />
      <button className="cta">Enregistrer</button>
    </form>
  );
}
