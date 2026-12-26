"use client";
import { useEffect, useRef, useState } from "react";
import { money, type Catalog, type TrackedOrder } from "../../lib/core";
import {
  current,
  isActive,
  nextMoves,
  type Status,
  delays,
  hour,
  postponed,
  readyText,
} from "../../lib/flow";
import { startAt, stateLabel, waits } from "../../lib/later";
import AccountBox, {
  PasswordForm,
  StaffLogin,
  useAccount,
  useSend,
  type Me,
} from "../account";
import { isTrial } from "../../lib/launch";
import { api, reason, usePolling } from "../client";
import type { DishRequest } from "../../lib/requests";
import Dishes from "../admin/dishes";
import Hours from "../hours";
import { usePages } from "../admin/pager";
import Mine from "./earnings";
import MyRounds from "./rounds";
import Alerts from "../alerts";
import Share from "../share";
import Shell from "../shell";
export default function Pro() {
  const [me, setMe] = useAccount();
  return (
    <Shell title="Espace pro">
      {me === undefined ? (
        <p>Chargement…</p>
      ) : !me ? (
        <>
          <h2>Connexion du personnel</h2>
          <StaffLogin onChange={setMe} />
          <p>Accès oublié ? L’administrateur peut vous en créer un nouveau.</p>
        </>
      ) : me.role === "kitchen" ? (
        <Kitchen key={me.phone} me={me} setMe={setMe} />
      ) : me.role === "courier" ? (
        <Courier key={me.phone} me={me} setMe={setMe} />
      ) : (
        <>
          <AccountBox me={me} onChange={setMe} />
          {me.role === "client" ? (
            <p>Cet espace est réservé aux restaurants et aux livreurs.</p>
          ) : (
            <>
              {me.role === "admin" && (
                <a href="/admin">Administration du site</a>
              )}
              <Board key={me.phone} me={me} />
              <PasswordForm />
            </>
          )}
        </>
      )}
    </Shell>
  );
}
const tabs = {
  commandes: "Commandes",
  carte: "Ma carte",
  horaires: "Horaires",
  chiffres: "Mes chiffres",
  compte: "Mon compte",
};
// L'onglet actif est dans l'adresse ; moved prévient d'un changement.
function useTab<T extends Record<string, string>>(tabs: T, moved?: () => void) {
  const [tab, pick] = useState<keyof T>("commandes");
  useEffect(() => {
    const read = () => {
      const name = location.hash.slice(1);
      pick(Object.hasOwn(tabs, name) ? name : "commandes");
      moved?.();
    };
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);
  const bar = (
    <div className="tabs">
      {Object.entries(tabs).map(([key, name]) => (
        <a
          key={key}
          href={"#" + key}
          className={tab === key ? "active" : ""}
          aria-current={tab === key ? "page" : undefined}
        >
          {name}
        </a>
      ))}
    </div>
  );
  return [tab, bar] as const;
}
const courierTabs = {
  commandes: "Courses",
  chiffres: "Mes chiffres",
  compte: "Mon compte",
};
function Courier({ me, setMe }: { me: Me; setMe: (me: Me | null) => void }) {
  const [tab, bar] = useTab(courierTabs);
  return (
    <div className="kitchen">
      {bar}
      {/* Reste active dans les autres onglets pour sonner aux courses. */}
      <div hidden={tab !== "commandes"}>
        <Board me={me} />
      </div>
      {tab === "chiffres" && <MyRounds />}
      {tab === "compte" && (
        <>
          <AccountBox me={me} onChange={setMe} />
          <PasswordForm />
        </>
      )}
    </div>
  );
}
type Data = Catalog & { requests: DishRequest[] };
// Espace d'un restaurant.
function Kitchen({ me, setMe }: { me: Me; setMe: (me: Me | null) => void }) {
  const [data, setData] = useState<Data>();
  const { send, busy, warn, alert } = useSend("/api/manage");
  const load = () =>
    api(undefined, "GET", "/api/manage")
      .then(setData)
      .catch(() => warn("Données indisponibles. Rechargez la page."));
  const [tab, bar] = useTab(tabs, () => {
    warn("");
    load();
  });
  const run = async (body: object) => {
    const result = await send(body);
    if (result) await load();
    return result;
  };
  const shop = data?.restaurants[0];
  return (
    <div className="kitchen">
      {shop && (
        <div className="head">
          <h2>{shop.name}</h2>
          <button
            role="switch"
            aria-checked={shop.enabled}
            className="ghost switch"
            disabled={busy}
            onClick={() =>
              run({ action: "open", id: shop.id, value: !shop.enabled })
            }
          >
            {shop.enabled ? "Ouvert · Fermer" : "Fermé · Ouvrir aux commandes"}
          </button>
        </div>
      )}
      {bar}
      {alert}
      {/* Reste active dans les autres onglets pour sonner aux commandes. */}
      <div hidden={tab !== "commandes"}>
        <Board me={me} />
      </div>
      {tab === "chiffres" && <Mine />}
      {tab === "compte" && (
        <>
          <AccountBox me={me} onChange={setMe} />
          <PasswordForm />
        </>
      )}
      {shop && (
        <fieldset disabled={busy}>
          {tab === "carte" && (
            <Share
              id={shop.id}
              name={shop.name}
              label="Partager ma carte"
              poster
            />
          )}
          {tab === "carte" && (
            <Dishes
              shop={shop}
              dishes={data.dishes}
              requests={data.requests}
              run={run}
            />
          )}
          {tab === "horaires" && <Hours shop={shop} save={run} />}
        </fieldset>
      )}
    </div>
  );
}
function beep() {
  try {
    const audio = new AudioContext(),
      tone = audio.createOscillator(),
      volume = audio.createGain();
    volume.gain.value = 0.2;
    tone.connect(volume).connect(audio.destination);
    tone.frequency.value = 880;
    tone.start();
    tone.stop(audio.currentTime + 0.4);
    tone.onended = () => audio.close();
  } catch {}
}
export function Board({ me }: { me: Me }) {
  const [orders, list] = useState<TrackedOrder[]>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const { refresh, offline } = usePolling<TrackedOrder>(
    true,
    list,
    "/api/orders?vue=pro",
  );
  const todo = (orders ?? [])
    .filter((o) => {
      const status = current(o.events);
      return isActive(status) && nextMoves(status, me.role).length;
    })
    .sort((a, b) => startAt(a) - startAt(b));
  const { shown, pager } = usePages(todo, "Pages de commandes");
  // Signale les commandes arrivées depuis le dernier passage.
  const known = useRef<Set<string>>(undefined);
  useEffect(() => {
    if (!orders) return;
    // Une commande pour plus tard sonne aussi quand il faut la commencer.
    const ids = todo.map((o) => o.id),
      signals = [
        ...ids,
        ...todo
          .filter((o) => startAt(o) > o.time && !waits(o))
          .map((o) => o.id + " début"),
      ];
    if (known.current && signals.some((s) => !known.current!.has(s))) beep();
    known.current = new Set([...(known.current ?? []), ...signals]);
    document.title =
      (ids.length ? `(${ids.length}) ` : "") +
      (me.role === "admin" ? "Administration" : "Espace pro") +
      " • Yami";
  }, [orders]);
  function move(id: string, status: Status, minutes?: number) {
    if (status === "annulee" && !confirm("Annuler cette commande ?")) return;
    return change({ id, status, minutes });
  }
  async function change(body: object) {
    wait(true);
    warn("");
    try {
      await api(body, "PATCH");
    } catch (e) {
      warn(
        reason(e) ?? "Action refusée : la commande a peut-être déjà évolué.",
      );
    } finally {
      await refresh();
      wait(false);
    }
  }
  return (
    <>
      <h2>Commandes à traiter</h2>
      <p>
        Gardez cet écran affiché : il s’actualise toutes les 5 secondes et sonne
        à chaque nouvelle commande.
      </p>
      <Alerts role={me.role} />
      {error && <p role="alert">{error}</p>}
      {offline && (
        <p role="alert">Commandes indisponibles. Nouvel essai en cours.</p>
      )}
      {shown.map((o) => (
        <article key={o.id}>
          <strong>
            {stateLabel(o)} · #{o.id.slice(0, 6)}
          </strong>
          <small>
            {new Date(o.time).toLocaleString("fr-FR")} · {o.restaurantName}
          </small>
          {o.lines.map((l) => (
            <div key={l.id}>
              {l.count} × {l.name}
            </div>
          ))}
          {o.wanted && (
            <p className="notice">
              Livraison vers {hour(o.wanted)}
              {waits(o) && ` · à commencer vers ${hour(startAt(o))}`}
            </p>
          )}
          {isTrial(o) && (
            <p className="notice">
              Commande d’essai : rien à préparer ni à livrer.
            </p>
          )}
          {o.note && me.role !== "courier" && (
            <p className="notice">Précision : {o.note}</p>
          )}
          <p>
            {o.address}
            {o.phone && (
              <>
                <br />
                {o.customer} · <a href={"tel:" + o.phone}>{o.phone}</a>
              </>
            )}
            {me.role !== "kitchen" && (
              <>
                <br />À encaisser : {money(o.total)}
                {o.pay !== undefined && (
                  <>
                    <br />
                    Votre gain : {money(o.pay)}
                  </>
                )}
              </>
            )}
            {o.rider && (
              <>
                <br />
                Livreur : {o.rider.name}{" "}
                <a href={"tel:" + o.rider.phone}>{o.rider.phone}</a>
              </>
            )}
          </p>
          {readyText(o.events) && (
            <p className="notice">À finir {readyText(o.events)}</p>
          )}
          {!waits(o) && postponed(o.events, Date.now(), o.wanted) && (
            <button
              className="ghost"
              style={{ marginTop: "0.8rem" }}
              disabled={busy}
              onClick={() =>
                change({ id: o.id, later: o.events.at(-1)!.ready ?? 0 })
              }
            >
              Ajouter 10 minutes
            </button>
          )}
          {current(o.events) === "recue" && o.wanted && (
            <div className="actions">
              <button
                className="cta"
                disabled={busy}
                onClick={() => move(o.id, "acceptee")}
              >
                Accepter pour {hour(o.wanted)}
              </button>
            </div>
          )}
          {current(o.events) === "recue" && !o.wanted && (
            <>
              <p>Accepter, commande prête dans :</p>
              <div className="actions">
                {delays.map((n) => (
                  <button
                    key={n}
                    className="cta"
                    disabled={busy}
                    aria-label={`Accepter, prête dans ${n} minutes`}
                    onClick={() => move(o.id, "acceptee", n)}
                  >
                    {n} min
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="actions">
            {nextMoves(current(o.events), me.role)
              .filter((m) => m.to !== "acceptee")
              .map((m) => (
                <button
                  key={m.to}
                  className={
                    m.to === "refusee" || m.to === "annulee" ? "ghost" : "cta"
                  }
                  disabled={busy}
                  onClick={() => move(o.id, m.to)}
                >
                  {m.label}
                </button>
              ))}
          </div>
        </article>
      ))}
      {pager}
      {!todo.length && (
        <p>
          {orders ? "Aucune commande à traiter." : !offline && "Chargement…"}
        </p>
      )}
    </>
  );
}
