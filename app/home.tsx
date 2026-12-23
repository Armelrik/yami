"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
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
  X,
  House,
  ClipboardList,
  User,
  LocateFixed,
} from "lucide-react";
import {
  categories,
  quote,
  money,
  parsePhone,
  usable,
  type Cart,
  type Catalog,
  type Order,
  type TrackedOrder,
} from "../lib/core";
import { current, labels, nextMoves } from "../lib/flow";
import { api, reason, usePolling } from "./client";
import AccountBox, { useAccount } from "./account";
import Timeline from "./timeline";
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
export default function Home({
  catalog,
  footer,
}: {
  catalog: Catalog;
  footer: ReactNode;
}) {
  const { restaurants, dishes, settings } = catalog;
  const [cart, setCart] = useState<Cart>({}),
    [favorites, fav] = useState<string[]>([]),
    [query, search] = useState(""),
    [category, filter] = useState(0),
    [panel, show] = useState(""),
    [selected, select] = useState(""),
    [address, locate] = useState(["", ""]),
    [contact, identify] = useState(["", ""]),
    [orders, list] = useState<TrackedOrder[]>([]),
    [draft, setDraft] = useState<Order>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [ready, init] = useState(false);
  const [me, setMe, sms] = useAccount();
  const modal = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null);
  const bill = quote(cart, catalog),
    shop = restaurants.find((r) => r.id === bill.lines[0]?.restaurant),
    dish = dishes.find((d) => d.id === selected);
  const complete = !!(address[0] && address[1] && contact[0] && contact[1]);
  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.yami || "null");
      if (data) {
        setCart(usable(data.cart, catalog));
        if (Array.isArray(data.favorites)) fav(data.favorites.map(String));
        const pair = (v: unknown): v is string[] =>
          Array.isArray(v) &&
          v.length === 2 &&
          v.every((x) => typeof x === "string");
        if (pair(data.address) && settings.zones.includes(data.address[0]))
          locate(data.address);
        if (pair(data.contact)) identify(data.contact);
      }
    } catch {}
    init(true);
  }, []);
  useEffect(() => {
    if (ready)
      localStorage.yami = JSON.stringify({ cart, favorites, address, contact });
  }, [cart, favorites, address, contact, ready]);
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
  function change(id: string, delta: number) {
    if (shop && dishes.find((d) => d.id === id)?.restaurant !== shop.id) {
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
          warn("Devis expiré ou restaurant fermé. Revenez au panier.");
          return;
        }
        setCart({});
        show("Mes commandes");
      } else {
        if (!complete) {
          show("Adresse de livraison");
          return;
        }
        setDraft(
          await api({
            cart,
            address: address.join(" · "),
            customer: contact[0],
            phone: contact[1],
          }),
        );
        show("Confirmer la commande");
      }
    } catch (e) {
      warn(
        reason(e) ??
          "Connexion impossible. Vérifiez vos commandes avant de réessayer.",
      );
    } finally {
      wait(false);
    }
  }
  const nameOf = (id: string) => restaurants.find((r) => r.id === id)?.name;
  const isOpen = (id: string) => restaurants.find((r) => r.id === id)?.open;
  const matches = dishes.filter(
    (d) =>
      (!category || d.category === category) &&
      normalize(d.name + " " + nameOf(d.restaurant)).includes(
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
      {shop ? (
        <>
          <h3>{shop.name}</h3>
          {bill.lines.map((l) => (
            <div className="line" key={l.id}>
              <img src={l.image} alt="" />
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
              {address[0] || "Où livrer ?"}
              <small>{address[1] || "Ajoutez votre adresse"}</small>
            </div>
            <ChevronRight />
          </button>
          {totals(bill)}
          <button
            className="cta"
            disabled={busy || !shop.open}
            onClick={() => checkout()}
          >
            {shop.open ? "Commander" : "Restaurant fermé"}
          </button>
          {settings.eta && (
            <small className="eta">
              <Clock />
              {settings.eta}
            </small>
          )}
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
            {address[0] || "Où livrer ?"}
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
          {!restaurants.some((r) => r.open) && (
            <p className="notice" role="status">
              Nos restaurants sont fermés pour le moment. Parcourez la carte,
              les commandes rouvriront bientôt.
            </p>
          )}
          <h2 id="plats">
            {query
              ? "Résultats"
              : category
                ? categories[category]
                : "Plats du jour"}
          </h2>
          <div className="grid">
            {matches.map((d) => (
              <article key={d.id}>
                <button
                  className="dish"
                  onClick={() => {
                    select(d.id);
                    show("Détail du plat");
                  }}
                >
                  <img src={d.image} alt="" />
                  <strong>{d.name}</strong>
                  <small>
                    {nameOf(d.restaurant)}
                    {!isOpen(d.restaurant)
                      ? " · Fermé"
                      : !d.available && " · Épuisé"}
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
                  disabled={!d.available || !isOpen(d.restaurant)}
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
          <h2>Nos restaurants</h2>
        </section>
        <aside>
          {basket}
          {!panel && error}
        </aside>
        <div className="grid shops">
          {restaurants.map(({ id, name, image, open }) => (
            <button
              key={id}
              onClick={() => {
                browse(name);
                scroll();
              }}
            >
              <img src={image} alt="" />
              {name}
              <small>{open ? "Ouvert" : "Fermé"}</small>
            </button>
          ))}
        </div>
      </main>
      {footer}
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
        {panel === "Détail du plat" && dish && (
          <>
            <img className="detail" src={dish.image} alt="" />
            <strong>{dish.name}</strong>
            <p>
              {nameOf(dish.restaurant)}
              {settings.eta && " · " + settings.eta}
            </p>
            <p>Allergènes non renseignés : appelez-nous en cas de doute.</p>
            <button
              className="cta"
              disabled={!dish.available || !isOpen(dish.restaurant)}
              onClick={() => change(dish.id, 1)}
            >
              {!isOpen(dish.restaurant)
                ? "Restaurant fermé"
                : dish.available
                  ? "Ajouter · " + money(dish.price)
                  : "Épuisé"}
            </button>
          </>
        )}
        {panel === "Changer de restaurant ?" && dish && (
          <>
            <p>
              Ajouter {dish.name} remplacera votre panier chez {shop?.name}.
            </p>
            <button
              className="cta"
              onClick={() => {
                setCart({ [dish.id]: 1 });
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
              const phone = parsePhone(f.get("phone"));
              if (!phone)
                return warn("Téléphone invalide : 8 chiffres attendus.");
              locate([
                String(f.get("zone")),
                String(f.get("point")).trim().slice(0, 150),
              ]);
              identify([String(f.get("customer")).trim(), phone]);
              show(shop ? "Mon panier" : "");
            }}
          >
            Votre nom
            <input
              name="customer"
              aria-label="Votre nom"
              required
              minLength={2}
              maxLength={80}
              pattern=".*\S.*\S.*"
              autoComplete="name"
              defaultValue={contact[0]}
            />
            Téléphone
            <input
              name="phone"
              aria-label="Téléphone"
              type="tel"
              required
              autoComplete="tel"
              placeholder="70 00 00 00"
              defaultValue={contact[1]}
            />
            Quartier
            <select
              name="zone"
              aria-label="Quartier"
              required
              defaultValue={address[0]}
            >
              <option value="" disabled>
                Choisir
              </option>
              {settings.zones.map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
            Point de repère
            <input
              name="point"
              aria-label="Point de repère"
              placeholder="Rue, bâtiment, repère proche"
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
            <p>
              Le restaurant et le livreur s’en servent pour votre commande.{" "}
              <a href="/infos#confidentialite">Confidentialité</a>
            </p>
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
            <p>
              {draft.customer} · {draft.phone}
              <br />
              {draft.address}
            </p>
            {totals(draft)}
            <p>Paiement en espèces à la livraison · Prix garanti 5 min</p>
            <p>Le restaurant peut vous appeler avant de préparer le repas.</p>
            <button
              className="cta"
              disabled={busy}
              onClick={() => checkout(true)}
            >
              Valider la commande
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
                    <p>
                      {o.restaurantName}
                      <br />
                      {o.address}
                    </p>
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
            {(me || sms) && (
              <>
                {" "}
                <AccountBox
                  me={me}
                  onChange={(next) => {
                    setMe(next);
                    list([]);
                  }}
                />
                <hr />
              </>
            )}
            <button onClick={() => show("Mes commandes")}>
              Mes commandes <ChevronRight />
            </button>
            {me && me.role !== "client" && (
              <a href="/pro">
                Espace pro <ChevronRight />
              </a>
            )}
            <hr />
            <strong>Mes favoris</strong>
            {dishes.some((d) => favorites.includes(d.id)) ? (
              dishes
                .filter((d) => favorites.includes(d.id))
                .map(({ id, name }) => (
                  <button
                    key={id}
                    onClick={() => {
                      select(id);
                      show("Détail du plat");
                    }}
                  >
                    {name}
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
