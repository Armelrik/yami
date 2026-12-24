"use client";
import { useEffect, useState, type FormEvent } from "react";
import {
  categories,
  money,
  normalize,
  shopStatus,
  type Catalog,
  type Dish,
  type Promo,
  type Restaurant,
  type TrackedOrder,
} from "../../lib/core";
import { current, labels } from "../../lib/flow";
import AccountBox, {
  roles,
  StaffLogin,
  useAccount,
  useSend,
  type Me,
} from "../account";
import { api, usePolling } from "../client";
import Hours from "../hours";
import Picture from "../picture";
import Shell from "../shell";
import type { Rates } from "../../lib/commissions";
import Accounting from "./accounting";
import Commissions from "./commissions";
import { Promos, Reviews, type AdminReview } from "./offers";
type Data = Catalog & {
  staff: (Me & { id: string })[];
  promos: Promo[];
  reviews: AdminReview[];
  rates: Rates;
};
type Send = (body: object) => Promise<any>;
const tabs = [
  "Commandes",
  "Comptes",
  "Commissions",
  "Carte",
  "Promos",
  "Avis",
  "Équipe",
  "Réglages",
];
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
              history.replaceState(null, "", "/admin");
              setSetup(undefined);
              setMe(next);
            }}
          />
        </>
      ) : (
        <>
          <AccountBox me={me} onChange={setMe} />
          <a href="/pro">Traiter les commandes · Mot de passe</a>
          {me.role === "admin" ? (
            <Panel />
          ) : (
            <p>Cet espace est réservé à l’administrateur.</p>
          )}
        </>
      )}
    </Shell>
  );
}
function Panel() {
  const [tab, pick] = useState(0),
    [data, setData] = useState<Data>(),
    [failed, fail] = useState(false);
  const { send, busy, alert } = useSend("/api/manage");
  const load = () =>
    api(undefined, "GET", "/api/manage")
      .then((d) => {
        setData(d);
        fail(false);
      })
      .catch(() => fail(true));
  useEffect(() => {
    load();
  }, []);
  const run: Send = async (body) => {
    const result = await send(body);
    if (result) await load();
    return result;
  };
  return (
    <>
      <div className="tabs" style={{ marginTop: "1.2rem" }}>
        {tabs.map((name, i) => (
          <button
            key={name}
            className={tab === i ? "active" : ""}
            aria-pressed={tab === i}
            onClick={() => pick(i)}
          >
            {name}
          </button>
        ))}
      </div>
      {alert}
      {failed && <p role="alert">Données indisponibles. Rechargez la page.</p>}
      {tab === 0 && <Orders />}
      {tab === 1 && <Accounting />}
      {data && (
        <fieldset disabled={busy}>
          {tab === 2 && (
            <Commissions
              rates={data.rates}
              restaurants={data.restaurants}
              run={run}
            />
          )}
          {tab === 3 && <Menu data={data} run={run} />}
          {tab === 4 && <Promos promos={data.promos} run={run} />}
          {tab === 5 && <Reviews reviews={data.reviews} run={run} />}
          {tab === 6 && <Staff data={data} run={run} />}
          {tab === 7 && <Options data={data} run={run} />}
        </fieldset>
      )}
    </>
  );
}
function Orders() {
  const [orders, list] = useState<TrackedOrder[]>();
  const { offline } = usePolling<TrackedOrder>(
    true,
    list,
    "/api/orders?vue=pro",
  );
  return (
    <>
      <h2>Commandes</h2>
      {offline && <p role="alert">Commandes indisponibles.</p>}
      {orders?.map((o) => (
        <details key={o.id}>
          <summary>
            {labels[current(o.events)]} · #{o.id.slice(0, 6)} · {money(o.total)}
          </summary>
          <p>
            {new Date(o.time).toLocaleString("fr-FR")} · {o.restaurantName}
            <br />
            {o.lines.map((l) => `${l.count} × ${l.name}`).join(", ")}
            <br />
            {o.customer} {o.phone && <a href={"tel:" + o.phone}>{o.phone}</a>}
            <br />
            {o.address}
            {o.promo && (
              <>
                <br />
                Code {o.promo}
                {o.discount > 0 && " · −" + money(o.discount)}
              </>
            )}
          </p>
        </details>
      ))}
      {orders && !orders.length && <p>Aucune commande pour le moment.</p>}
      <p>Les 100 dernières commandes sont affichées.</p>
    </>
  );
}
// Réduit la photo dans le navigateur avant l'envoi.
async function shrink(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || !file.size) return undefined;
  const picture = await createImageBitmap(file);
  const ratio = Math.min(1, 900 / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * ratio);
  canvas.height = Math.round(picture.height * ratio);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8).split(",")[1];
}
function useItemForm(
  run: Send,
  build: (f: FormData) => object,
  done: () => void,
) {
  const [error, warn] = useState("");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    warn("");
    let image;
    try {
      image = await shrink(f.get("photo"));
    } catch {
      return warn("Cette photo ne peut pas être lue.");
    }
    if (await run({ ...build(f), image })) {
      form.reset();
      done();
    }
  };
  return { submit, alert: error && <p role="alert">{error}</p> };
}
const Description = ({ value }: { value?: string }) => (
  <>
    Description
    <textarea
      name="description"
      aria-label="Description"
      rows={2}
      maxLength={300}
      defaultValue={value}
    />
  </>
);
const Photo = () => (
  <>
    Photo
    <input type="file" name="photo" aria-label="Photo" accept="image/*" />
  </>
);
function RestaurantForm({
  value,
  run,
  done,
}: {
  value?: Restaurant;
  run: Send;
  done: () => void;
}) {
  const { submit, alert } = useItemForm(
    run,
    (f) => ({
      action: "restaurant",
      id: value?.id,
      name: f.get("name"),
      zone: f.get("zone"),
      description: f.get("description"),
    }),
    done,
  );
  return (
    <form onSubmit={submit}>
      Nom
      <input
        name="name"
        aria-label="Nom du restaurant"
        required
        maxLength={80}
        defaultValue={value?.name}
      />
      Quartier
      <input
        name="zone"
        aria-label="Quartier du restaurant"
        maxLength={60}
        defaultValue={value?.zone}
      />
      <Description value={value?.description} />
      <Photo />
      <button className="cta">Enregistrer</button>
      {alert}
    </form>
  );
}
function DishForm({
  value,
  restaurant,
  run,
  done,
}: {
  value?: Dish;
  restaurant: string;
  run: Send;
  done: () => void;
}) {
  const { submit, alert } = useItemForm(
    run,
    (f) => ({
      action: "dish",
      id: value?.id,
      restaurant,
      name: f.get("name"),
      price: Number(f.get("price")),
      category: Number(f.get("category")),
      description: f.get("description"),
    }),
    done,
  );
  return (
    <form onSubmit={submit}>
      Nom
      <input
        name="name"
        aria-label="Nom du plat"
        required
        maxLength={80}
        defaultValue={value?.name}
      />
      Prix en F CFA
      <input
        name="price"
        aria-label="Prix"
        type="number"
        min={1}
        max={1000000}
        required
        defaultValue={value?.price}
      />
      Catégorie
      <select
        name="category"
        aria-label="Catégorie"
        defaultValue={value?.category ?? 1}
      >
        {categories.slice(1).map((c, i) => (
          <option key={c} value={i + 1}>
            {c}
          </option>
        ))}
      </select>
      <Description value={value?.description} />
      <Photo />
      <button className="cta">Enregistrer</button>
      {alert}
    </form>
  );
}
const PER_PAGE = 10;
function Menu({ data, run }: { data: Data; run: Send }) {
  const [editing, edit] = useState(""),
    [query, search] = useState(""),
    [wanted, turn] = useState(1);
  const matches = data.restaurants.filter((r) =>
    normalize(r.name + " " + r.zone).includes(normalize(query.trim())),
  );
  const pages = Math.max(1, Math.ceil(matches.length / PER_PAGE)),
    page = Math.min(wanted, pages);
  const close = () => edit("");
  const remove = (kind: string, id: string, name: string) => {
    if (confirm(`Retirer « ${name} » du site ?`))
      run({ action: "archive", kind, id });
  };
  return (
    <>
      <h2>Restaurants et plats</h2>
      <input
        className="find"
        type="search"
        aria-label="Rechercher un restaurant"
        placeholder="Rechercher un restaurant ou un quartier"
        value={query}
        onChange={(e) => {
          search(e.target.value);
          turn(1);
        }}
      />
      {!matches.length && <p role="status">Aucun restaurant trouvé.</p>}
      {matches.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((r) => (
        <details key={r.id}>
          <summary>
            {r.name} · {shopStatus(r)}
          </summary>
          <div className="actions">
            <button
              role="switch"
              aria-checked={r.enabled}
              className="ghost switch"
              onClick={() =>
                run({ action: "open", id: r.id, value: !r.enabled })
              }
            >
              {r.enabled ? "Fermer" : "Ouvrir aux commandes"}
            </button>
            <button
              className="ghost"
              onClick={() => edit(editing === "r" + r.id ? "" : "r" + r.id)}
            >
              Modifier
            </button>
            <button
              className="ghost"
              onClick={() => remove("restaurant", r.id, r.name)}
            >
              Retirer
            </button>
          </div>
          {editing === "r" + r.id && (
            <RestaurantForm value={r} run={run} done={close} />
          )}
          <Hours shop={r} save={run} />
          {data.dishes
            .filter((d) => d.restaurant === r.id)
            .map((d) => (
              <article key={d.id}>
                <div className="row">
                  <Picture src={d.image} category={d.category} />
                  <div>
                    <strong>{d.name}</strong>
                    {money(d.price)} · {categories[d.category]}
                  </div>
                </div>
                <div className="actions">
                  <button
                    role="switch"
                    aria-checked={d.available}
                    className="ghost switch"
                    onClick={() =>
                      run({
                        action: "available",
                        id: d.id,
                        value: !d.available,
                      })
                    }
                  >
                    {d.available ? "Disponible" : "Épuisé"}
                  </button>
                  <button
                    className="ghost"
                    onClick={() => edit(editing === d.id ? "" : d.id)}
                  >
                    Modifier
                  </button>
                  <button
                    className="ghost"
                    onClick={() => remove("dish", d.id, d.name)}
                  >
                    Retirer
                  </button>
                </div>
                {editing === d.id && (
                  <DishForm
                    value={d}
                    restaurant={r.id}
                    run={run}
                    done={close}
                  />
                )}
              </article>
            ))}
          <details>
            <summary>Ajouter un plat</summary>
            <DishForm restaurant={r.id} run={run} done={close} />
          </details>
        </details>
      ))}
      {pages > 1 && (
        <div
          className="pages"
          role="navigation"
          aria-label="Pages de restaurants"
        >
          <button
            className="ghost"
            disabled={page === 1}
            onClick={() => turn(page - 1)}
          >
            Précédent
          </button>
          <span>
            Page {page} sur {pages}
          </span>
          <button
            className="ghost"
            disabled={page === pages}
            onClick={() => turn(page + 1)}
          >
            Suivant
          </button>
        </div>
      )}
      <details>
        <summary>Ajouter un restaurant</summary>
        <RestaurantForm
          run={run}
          done={() => {
            // Le nouveau restaurant est le dernier : on affiche sa page.
            close();
            search("");
            turn(Infinity);
          }}
        />
      </details>
    </>
  );
}
function Staff({ data, run }: { data: Data; run: Send }) {
  const [role, pick] = useState("kitchen"),
    [access, give] = useState<{ phone: string; password: string }>();
  return (
    <>
      <h2>Équipe</h2>
      {access && (
        <p className="notice" role="status">
          Accès de {access.phone} · Mot de passe :{" "}
          <code>{access.password}</code>
          <br />
          Notez-le maintenant, il ne sera plus affiché. Connexion sur /pro.
        </p>
      )}
      {data.staff.map((s) => (
        <article key={s.id}>
          <div className="row">
            <div>
              <strong>{s.phone}</strong>
              {roles[s.role]}
              {s.restaurant &&
                " · " +
                  (data.restaurants.find((r) => r.id === s.restaurant)?.name ??
                    "Restaurant retiré")}
            </div>
            <button
              className="ghost"
              onClick={() => {
                if (confirm(`Retirer l’accès de ${s.phone} ?`))
                  run({ action: "revoke", id: s.id });
              }}
            >
              Retirer
            </button>
          </div>
        </article>
      ))}
      <h3 style={{ marginTop: "1.5rem" }}>Créer ou renouveler un accès</h3>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = new FormData(form);
          const result = await run({
            action: "staff",
            phone: f.get("phone"),
            role,
            restaurant: f.get("restaurant"),
          });
          if (result) {
            give(result);
            form.reset();
          }
        }}
      >
        Téléphone
        <input name="phone" aria-label="Téléphone" type="tel" required />
        Rôle
        <select
          aria-label="Rôle"
          value={role}
          onChange={(e) => pick(e.target.value)}
        >
          {(["kitchen", "courier", "admin"] as const).map((r) => (
            <option key={r} value={r}>
              {roles[r]}
            </option>
          ))}
        </select>
        {role === "kitchen" && (
          <>
            Restaurant
            <select name="restaurant" aria-label="Restaurant" required>
              {data.restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </>
        )}
        <button className="cta">Créer l’accès</button>
      </form>
    </>
  );
}
function Options({ data, run }: { data: Data; run: Send }) {
  const s = data.settings,
    [done, finish] = useState(false);
  const field = (name: keyof typeof s, label: string, type = "text") => (
    <>
      {label}
      <input
        name={name}
        aria-label={label}
        type={type}
        min={type === "number" ? 0 : undefined}
        required={type === "number"}
        defaultValue={String(s[name])}
      />
    </>
  );
  return (
    <>
      <h2>Réglages</h2>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget));
          finish(false);
          finish(
            !!(await run({
              ...f,
              action: "settings",
              delivery: Number(f.delivery),
              service: Number(f.service),
              zones: String(f.zones).split("\n"),
            })),
          );
        }}
      >
        {field("delivery", "Frais de livraison (F CFA)", "number")}
        {field("service", "Frais de service (F CFA)", "number")}
        {field("eta", "Délai annoncé, par exemple 30 à 45 min")}
        Quartiers livrés, un par ligne
        <textarea
          name="zones"
          aria-label="Quartiers"
          rows={7}
          required
          defaultValue={s.zones.join("\n")}
        />
        <h3>Footer et mentions légales</h3>
        {field("editor", "Nom ou société éditrice")}
        {field("phone", "Téléphone de contact", "tel")}
        {field("email", "E-mail de contact", "email")}
        {field("address", "Adresse")}
        <button className="cta">Enregistrer</button>
        {done && <p role="status">Réglages enregistrés.</p>}
      </form>
    </>
  );
}
