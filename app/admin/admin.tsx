"use client";
import {
  ClipboardList,
  Settings as Gear,
  Store,
  Tag,
  Wallet,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { Rates } from "../../lib/commissions";
import type { Catalog, Promo } from "../../lib/core";
import type { DishRequest } from "../../lib/requests";
import AccountBox, {
  PasswordForm,
  StaffLogin,
  useAccount,
  useSend,
  type Me,
} from "../account";
import { api } from "../client";
import { Board } from "../pro/pro";
import Shell from "../shell";
import Accounting from "./accounting";
import Statistics from "./statistics";
import Balances from "./balances";
import Commissions from "./commissions";
import Customers from "./customers";
import Featured from "./featured";
import type { Send } from "./forms";
import { Promos, Reviews, type AdminReview } from "./offers";
import Loyalty from "./loyalty";
import type { Loyalty as Rule } from "../../lib/loyalty";
import Pay from "./pay";
import Launch from "./launch";
import History from "./orders";
import { Options, Staff } from "./settings";
import { ShopList, ShopPage } from "./shops";
import Validate from "./validate";
import Zones from "./zones";
export type Data = Catalog & {
  staff: (Me & { id: string; name: string })[];
  trials: number;
  pay: number;
  loyalty: Rule & { used: number };
  promos: Promo[];
  reviews: AdminReview[];
  rates: Rates;
  requests: DishRequest[];
};
// Rubriques et sous-onglets ; l'adresse #rubrique/onglet garde la position.
const menu = {
  commandes: {
    name: "Commandes",
    icon: ClipboardList,
    tabs: { encours: "En cours", historique: "Historique", clients: "Clients" },
  },
  restaurants: {
    name: "Restaurants",
    icon: Store,
    tabs: { liste: "Liste et plats", valider: "À valider", avis: "Avis" },
  },
  finances: {
    name: "Finances",
    icon: Wallet,
    tabs: {
      comptes: "Comptes",
      soldes: "Soldes",
      commissions: "Commissions",
      statistiques: "Statistiques",
    },
  },
  promos: {
    name: "Promos",
    icon: Tag,
    tabs: { codes: "Codes promo", une: "À la une", fidelite: "Fidélité" },
  },
  reglages: {
    name: "Réglages",
    icon: Gear,
    tabs: {
      livraison: "Livraison",
      quartiers: "Quartiers",
      contact: "Contact",
      equipe: "Équipe",
      compte: "Mon compte",
    },
  },
};
type Section = keyof typeof menu;
function usePlace() {
  const [hash, move] = useState("");
  useEffect(() => {
    const read = () => move(location.hash.slice(1));
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);
  const [a, b, id, part] = hash.split("/");
  const section = (Object.hasOwn(menu, a) ? a : "commandes") as Section;
  const tabs: Record<string, string> = menu[section].tabs;
  const tab = b && Object.hasOwn(tabs, b) ? b : Object.keys(tabs)[0];
  return { section, tabs, tab, id, part };
}
export default function Admin() {
  const [me, setMe] = useAccount(),
    [setup, setSetup] = useState<string>();
  useEffect(() => {
    // Le jeton est dans l'ancre : il n'est jamais transmis dans une URL au serveur.
    setSetup(location.hash.match(/^#installation=(.+)$/)?.[1]);
  }, []);
  return (
    <Shell title="Administration">
      {me === undefined ? (
        <p>Chargement…</p>
      ) : !me ? (
        <>
          <h2>{setup ? "Premier administrateur" : "Connexion"}</h2>
          <StaffLogin
            setup={setup}
            onChange={(next) => {
              if (setup) history.replaceState(null, "", "/admin");
              setSetup(undefined);
              setMe(next);
            }}
          />
        </>
      ) : me.role === "admin" ? (
        <Panel me={me} setMe={setMe} />
      ) : (
        <>
          <AccountBox me={me} onChange={setMe} />
          <p>Cet espace est réservé à l’administrateur.</p>
        </>
      )}
    </Shell>
  );
}
function Panel({ me, setMe }: { me: Me; setMe: (me: Me | null) => void }) {
  const { section, tabs, tab, id, part } = usePlace(),
    [data, setData] = useState<Data>(),
    [failed, fail] = useState(false);
  const { send, busy, warn, alert } = useSend("/api/manage");
  const load = () =>
    api(undefined, "GET", "/api/manage")
      .then((d) => {
        setData(d);
        fail(false);
      })
      .catch(() => fail(true));
  // Chaque onglet repart de données fraîches et sans ancien message d'erreur.
  useEffect(() => {
    warn("");
    load();
  }, [section, tab]);
  const run: Send = async (body) => {
    const result = await send(body);
    if (result) await load();
    return result;
  };
  const shop = data?.restaurants.find((r) => r.id === id),
    waiting = data?.requests.length;
  return (
    <div className="office">
      <nav aria-label="Administration">
        {Object.entries(menu).map(([key, { name, icon: Icon }]) => (
          <a
            key={key}
            href={"#" + key}
            className={section === key ? "active" : ""}
            aria-current={section === key ? "page" : undefined}
          >
            <Icon />
            {name}
            {key === "restaurants" && !!waiting && (
              <span className="count">{waiting}</span>
            )}
          </a>
        ))}
      </nav>
      <div>
        {Object.keys(tabs).length > 1 && !shop && (
          <div className="tabs">
            {Object.entries(tabs).map(([key, name]) => (
              <a
                key={key}
                href={`#${section}/${key}`}
                className={tab === key ? "active" : ""}
                aria-current={tab === key ? "page" : undefined}
              >
                {name}
                {key === "valider" && !!waiting && ` (${waiting})`}
              </a>
            ))}
          </div>
        )}
        {alert}
        {failed && (
          <p role="alert">Données indisponibles. Rechargez la page.</p>
        )}
        {tab === "encours" && (
          <>
            <Board me={me} />
            {data && (
              <fieldset disabled={busy}>
                <Launch data={data} run={run} />
              </fieldset>
            )}
          </>
        )}
        {tab === "historique" && <History />}
        {tab === "clients" && <Customers />}
        {tab === "comptes" && <Accounting />}
        {tab === "soldes" && <Balances />}
        {tab === "statistiques" && <Statistics />}
        {tab === "compte" && (
          <>
            <h2>Mon compte</h2>
            <AccountBox me={me} onChange={setMe} />
            <PasswordForm />
          </>
        )}
        {data && (
          <fieldset disabled={busy}>
            {tab === "liste" &&
              (shop ? (
                <ShopPage
                  key={shop.id}
                  shop={shop}
                  dishes={data.dishes.filter((d) => d.restaurant === shop.id)}
                  part={part}
                  run={run}
                />
              ) : (
                <ShopList data={data} run={run} />
              ))}
            {tab === "valider" && <Validate data={data} run={run} />}
            {tab === "avis" && <Reviews reviews={data.reviews} run={run} />}
            {tab === "commissions" && (
              <Commissions
                rates={data.rates}
                restaurants={data.restaurants}
                run={run}
              />
            )}
            {tab === "commissions" && <Pay pay={data.pay} run={run} />}
            {tab === "codes" && <Promos promos={data.promos} run={run} />}
            {tab === "une" && <Featured data={data} run={run} />}
            {tab === "fidelite" && (
              <Loyalty
                key={data.loyalty.every}
                loyalty={data.loyalty}
                run={run}
              />
            )}
            {tab === "quartiers" && (
              <Zones settings={data.settings} run={run} />
            )}
            {tab === "equipe" && <Staff data={data} run={run} />}
            {(tab === "livraison" || tab === "contact") && (
              <Options
                key={tab}
                settings={data.settings}
                part={tab}
                run={run}
              />
            )}
          </fieldset>
        )}
      </div>
    </div>
  );
}
