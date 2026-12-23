"use client";
import { useEffect, useRef, useState } from "react";
import {
  MapPin,
  ChevronDown,
  ChevronRight,
  Search,
  ShoppingBag,
  Bell,
  Plus,
  Minus,
  Clock,
  Heart,
  Star,
  X,
  House,
  ClipboardList,
  User,
  LocateFixed,
} from "lucide-react";
import {
  menu,
  restaurants,
  categories,
  quote,
  money,
  type Cart,
  type Order,
  type TrackedOrder,
} from "../lib/core";
import { current, labels, nextMoves } from "../lib/flow";
import { api, usePolling } from "./client";
import AccountBox, { useAccount } from "./account";
import Timeline from "./timeline";
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
export default function Home() {
  const [cart, setCart] = useState<Cart>({ 0: 1 }),
    [favorites, fav] = useState<number[]>([]),
    [query, search] = useState(""),
    [category, filter] = useState(0),
    [panel, show] = useState(""),
    [selected, select] = useState(0),
    [address, locate] = useState(["Ouaga 2000", "Près du rond-point"]),
    [orders, list] = useState<TrackedOrder[]>([]),
    [draft, setDraft] = useState<Order>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [ready, init] = useState(false);
  const [me, setMe] = useAccount();
  const modal = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null);
  const bill = quote(cart),
    shop = bill.lines[0]?.restaurant;
  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.yami || "null");
      if (data) {
        quote(data.cart);
        setCart(data.cart);
        if (Array.isArray(data.favorites))
          fav(data.favorites.filter((id: number) => menu[id]));
        if (
          Array.isArray(data.address) &&
          data.address.length === 2 &&
          data.address.every((s: unknown) => typeof s === "string")
        )
          locate(data.address);
      }
    } catch {}
    init(true);
  }, []);
  useEffect(() => {
    if (ready) localStorage.yami = JSON.stringify({ cart, favorites, address });
  }, [cart, favorites, address, ready]);
  useEffect(() => {
    if (panel) modal.current?.showModal();
    else modal.current?.close();
    warn("");
  }, [panel]);
  const tracking = panel === "Mes commandes" || panel === "Notifications";
  const { refresh, offline } = usePolling(tracking, list);
  async function cancel(id: string) {
    wait(true);
    warn("");
    try {
      await api({ id, status: "annulee" }, "PATCH");
    } catch {
      warn("Annulation impossible : la commande a déjà évolué.");
    } finally {
      await refresh();
      wait(false);
    }
  }
  function browse(value = "", cat = 0) {
    search(value);
    filter(cat);
    show("");
  }
  function scroll() {
    document.getElementById("plats")?.scrollIntoView({ behavior: "smooth" });
  }
  function change(id: number, delta: number) {
    if (shop !== undefined && menu[id].restaurant !== shop) {
      select(id);
      show("Changer de restaurant ?");
      return;
    }
    const next = { ...cart, [id]: Math.min(20, (cart[id] || 0) + delta) };
    if (!next[id]) delete next[id];
    setCart(next);
    if (delta > 0 && panel !== "Mon panier") show("");
  }
  async function checkout(confirm = false) {
    wait(true);
    warn("");
    try {
      if (confirm && draft) {
        const result = await api({ id: draft.id });
        if (!result.ok) {
          warn("Devis expiré. Revenez au panier pour actualiser le prix.");
          return;
        }
        setCart({});
        show("Mes commandes");
      } else {
        setDraft(await api({ cart, address: address.join(" · ") }));
        show("Confirmer la commande");
      }
    } catch {
      warn("Connexion impossible. Vérifiez vos commandes avant de réessayer.");
    } finally {
      wait(false);
    }
  }
  const matches = menu
    .map((d, id) => ({ ...d, id }))
    .filter(
      (d) =>
        (!category || d.category === category) &&
        normalize(d.name + " " + restaurants[d.restaurant]).includes(
          normalize(query.trim()),
        ),
    );
  function totals(b: ReturnType<typeof quote>) {
    return (
      <div className="totals">
        {Object.entries({
          "Sous-total": b.subtotal,
          Livraison: b.delivery,
          Service: b.service,
          Total: b.total,
        }).map(([label, n]) => (
          <div key={label}>
            {label}
            <span>{money(n)}</span>
          </div>
        ))}
      </div>
    );
  }
  const basket = (
    <>
      <h2>
        <ShoppingBag /> Mon panier
      </h2>
      <hr />
      {shop !== undefined ? (
        <>
          <h3>{restaurants[shop]}</h3>
          {bill.lines.map((l) => (
            <div className="line" key={l.id}>
              <img src={"/" + l.id + ".webp"} alt="" />
              <div>
                <strong>{l.name}</strong>
                <div className="amount">
                  {money(l.price * l.count)}
                  <div className="step">
                    <button
                      aria-label="Retirer"
                      onClick={() => change(l.id, -1)}
                    >
                      <Minus />
                    </button>
                    {l.count}
                    <button
                      disabled={l.count === 20}
                      aria-label="Augmenter"
                      onClick={() => change(l.id, 1)}
                    >
                      <Plus />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
          <button
            className="address"
            onClick={() => show("Adresse de livraison")}
          >
            <MapPin />
            <div>
              {address[0]}
              <small>{address[1]}</small>
            </div>
            <ChevronRight />
          </button>
          {totals(bill)}
          <button className="cta" disabled={busy} onClick={() => checkout()}>
            Commander
          </button>
          <small className="eta">
            <Clock />
            25 à 35 min
          </small>
        </>
      ) : (
        <>
          <p>Votre panier est vide.</p>
          <button
            className="cta"
            onClick={() => {
              browse();
              scroll();
            }}
          >
            Voir les plats
          </button>
        </>
      )}
    </>
  );
  return (
    <>
      <header>
        <div className="bar">
          <button
            className="brand"
            onClick={() => {
              browse();
              window.scrollTo(0, 0);
            }}
          >
            <img src="/yami.svg" alt="Yami" />
          </button>
          <button
            className="location"
            onClick={() => show("Adresse de livraison")}
          >
            <MapPin />
            {address[0]}
            <ChevronDown />
          </button>
          <label>
            <Search />
            <input
              ref={input}
              type="search"
              value={query}
              onChange={(e) => browse(e.target.value)}
              placeholder="Un plat, un restaurant…"
            />
          </label>
          <button className="history" onClick={() => show("Mes commandes")}>
            <ShoppingBag /> Mes commandes
          </button>
          <button
            className="bell"
            aria-label="Notifications"
            onClick={() => show("Notifications")}
          >
            <Bell />
          </button>
          <button className="avatar" onClick={() => show("Mon profil")}>
            <img src="/9.webp" alt="Mon profil" />
          </button>
        </div>
      </header>
      <main>
        <section>
          <div className="hero">
            <h1>Une envie ? Yami !</h1>Vos plats préférés, livrés à Ouaga.
            <button
              className="red"
              onClick={() => {
                browse();
                scroll();
              }}
            >
              Voir les plats
            </button>
          </div>
          <div className="filters">
            {categories.map((c, i) => (
              <button
                key={c}
                className={category === i ? "active" : ""}
                onClick={() => browse("", i)}
              >
                <img alt="" src={"/" + [10, 0, 1, 3, 4, 5][i] + ".webp"} />
                {c}
              </button>
            ))}
          </div>
          <h2 id="plats">
            {query
              ? "Résultats"
              : category
                ? categories[category]
                : "Plats du jour"}
          </h2>
          <div className="grid">
            {matches.slice(0, query || category ? 6 : 3).map((d) => (
              <article key={d.id}>
                <button
                  className="dish"
                  onClick={() => {
                    select(d.id);
                    show(d.name);
                  }}
                >
                  <img src={"/" + d.id + ".webp"} alt="" />
                  <strong>{d.name}</strong>
                  <small>
                    {restaurants[d.restaurant]} · <Star />
                    {d.rating}
                  </small>
                  <b>{money(d.price)}</b>
                </button>
                <button
                  className="heart"
                  aria-label={"Favori " + d.name}
                  aria-pressed={favorites.includes(d.id)}
                  onClick={() =>
                    fav(
                      favorites.includes(d.id)
                        ? favorites.filter((n) => n !== d.id)
                        : [...favorites, d.id],
                    )
                  }
                >
                  <Heart />
                </button>
                <button
                  className="plus"
                  aria-label={"Ajouter " + d.name}
                  onClick={() => change(d.id, 1)}
                >
                  <Plus />
                </button>
              </article>
            ))}
          </div>
          {!matches.length && (
            <p>
              Aucun plat trouvé.{" "}
              <button onClick={() => browse()}>Tout afficher</button>
            </p>
          )}
          <h2>Restaurants à proximité</h2>
        </section>
        <aside>
          {basket}
          {!panel && error}
        </aside>
        <div className="grid shops">
          {restaurants.map((name, i) => (
            <button
              key={name}
              onClick={() => {
                browse(name);
                scroll();
              }}
            >
              <img src={"/" + (i + 6) + ".webp"} alt="" />
              {name}
            </button>
          ))}
        </div>
      </main>
      <nav>
        <button
          onClick={() => {
            browse();
            window.scrollTo(0, 0);
          }}
        >
          <House />
          Accueil
        </button>
        <button
          onClick={() => {
            browse();
            input.current?.focus();
          }}
        >
          <Search />
          Explorer
        </button>
        <button onClick={() => show("Mon panier")}>
          <ShoppingBag />
          Panier ({bill.lines.reduce((s, l) => s + l.count, 0)})
        </button>
        <button onClick={() => show("Mes commandes")}>
          <ClipboardList />
          Commandes
        </button>
        <button onClick={() => show("Mon profil")}>
          <User />
          Profil
        </button>
      </nav>
      <dialog ref={modal} onCancel={() => show("")}>
        <button className="close" aria-label="Fermer" onClick={() => show("")}>
          <X />
        </button>
        {panel === "Mon panier" ? basket : <h3>{panel}</h3>}
        {panel === menu[selected].name && (
          <>
            <img className="detail" src={"/" + selected + ".webp"} alt="" />
            <p>
              {restaurants[menu[selected].restaurant]} · 1 portion · 25 à 35 min
            </p>
            <p>Allergènes non renseignés</p>
            <button className="cta" onClick={() => change(selected, 1)}>
              Ajouter · {money(menu[selected].price)}
            </button>
          </>
        )}
        {panel === "Changer de restaurant ?" && (
          <>
            <p>
              Ajouter {menu[selected].name} remplacera votre panier chez{" "}
              {restaurants[shop]}.
            </p>
            <button
              className="cta"
              onClick={() => {
                setCart({ [selected]: 1 });
                show("");
              }}
            >
              Remplacer le panier
            </button>
          </>
        )}
        {panel === "Adresse de livraison" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              locate([String(f.get("zone")), String(f.get("point"))]);
              show("");
            }}
          >
            Quartier
            <select name="zone" defaultValue={address[0]}>
              {[
                "Ouaga 2000",
                "Koulouba",
                "Zone du Bois",
                "Patte d’Oie",
                "Gounghin",
                "Dassasgho",
              ].map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
            Point de repère
            <input
              name="point"
              required
              pattern=".*\S.*"
              maxLength={150}
              defaultValue={address[1]}
            />
            <button
              type="button"
              onClick={(e) => {
                const field = e.currentTarget.form!.elements.namedItem(
                  "point",
                ) as HTMLInputElement;
                const fail = () =>
                  warn("Position indisponible. Saisissez un repère.");
                if (!navigator.geolocation) return fail();
                navigator.geolocation.getCurrentPosition(
                  ({ coords: c }) => {
                    field.value =
                      c.latitude.toFixed(5) + ", " + c.longitude.toFixed(5);
                    warn("Vérifiez votre quartier avant de valider.");
                  },
                  fail,
                  { timeout: 10000 },
                );
              }}
            >
              <LocateFixed /> Utiliser ma position
            </button>
            <p>Démo · Le repère sera enregistré avec la commande.</p>
            <button className="cta">Valider l’adresse</button>
          </form>
        )}
        {panel === "Confirmer la commande" && draft && (
          <>
            {draft.lines.map((l) => (
              <p key={l.id}>
                {l.count} × {l.name}
              </p>
            ))}
            {draft.address}
            {totals(draft)}
            <p>Espèces à la livraison · Devis valable 5 min</p>
            <p>
              {me
                ? "Démo sans débit · Commande visible dans l’espace du restaurant."
                : "Simulation sans débit ni envoi au restaurant."}
            </p>
            <button
              className="cta"
              disabled={busy}
              onClick={() => checkout(true)}
            >
              {me ? "Valider la commande" : "Confirmer la simulation"}
            </button>
          </>
        )}
        {tracking &&
          (orders.length ? (
            orders.map((o) => (
              <div key={o.id}>
                <hr />
                <strong>
                  {labels[current(o.events)]} · #{o.id.slice(0, 6)}
                </strong>
                <p>
                  {new Date(o.time).toLocaleString("fr-FR")} · {money(o.total)}
                </p>
                {panel === "Mes commandes" && (
                  <>
                    {o.lines.map((l) => (
                      <div key={l.id}>
                        {l.count} × {l.name}
                      </div>
                    ))}
                    <p>{o.address}</p>
                    <Timeline order={o} />
                    {nextMoves(current(o.events), "client").map((m) => (
                      <button
                        key={m.to}
                        className="ghost"
                        disabled={busy}
                        onClick={() => cancel(o.id)}
                      >
                        Annuler la commande
                      </button>
                    ))}
                  </>
                )}
              </div>
            ))
          ) : (
            <p>Aucune commande pour le moment.</p>
          ))}
        {panel === "Mon profil" && (
          <>
            <AccountBox
              me={me}
              onChange={(next) => {
                setMe(next);
                list([]);
              }}
            />
            <hr />
            <button onClick={() => show("Mes commandes")}>
              Mes commandes <ChevronRight />
            </button>
            {me?.role !== "client" && (
              <a href="/pro">
                {me ? "Espace pro" : "Espace pro (démo)"} <ChevronRight />
              </a>
            )}
            <hr />
            <strong>Mes favoris</strong>
            {favorites.length ? (
              favorites.map((id) => (
                <button
                  key={id}
                  onClick={() => {
                    select(id);
                    show(menu[id].name);
                  }}
                >
                  {menu[id].name}
                  <ChevronRight />
                </button>
              ))
            ) : (
              <p>Aucun favori pour le moment.</p>
            )}
          </>
        )}
        {tracking && offline && <p role="alert">Historique indisponible.</p>}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </>
  );
}
