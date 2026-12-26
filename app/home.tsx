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
  Phone,
  User,
  LocateFixed,
} from "lucide-react";
import {
  categories,
  quote,
  money,
  normalize,
  deliveryFee,
  missing,
  feeRange,
  promoLabel,
  ratingLabel,
  shopStatus,
  parsePhone,
  usable,
  type Cart,
  type Catalog,
  type Dish,
  type Order,
  type Review,
  type TrackedOrder,
} from "../lib/core";
import type { Progress } from "../lib/loyalty";
import { isSample, isTrial } from "../lib/launch";
import { current, hour, isActive, nextMoves } from "../lib/flow";
import { api, reason, usePolling } from "./client";
import AccountBox, { useAccount } from "./account";
import { Follow } from "./alerts";
import { dishOf, startPrice } from "../lib/options";
import DishOrder from "./dish";
import { bookable, slots, stateLabel } from "../lib/later";
import Share from "./share";
import { featuredDishes } from "../lib/featured";
import Picture from "./picture";
import { ReviewForm, ReviewList, Stars } from "./reviews";
import Timeline from "./timeline";
const PER_VIEW = 9;
export default function Home({
  catalog,
  focus,
  reviews = [],
  footer,
}: {
  catalog: Catalog;
  focus?: string;
  reviews?: Review[];
  footer: ReactNode;
}) {
  const { dishes, settings } = catalog;
  // Les restaurants ouverts passent devant.
  const restaurants = [...catalog.restaurants].sort(
    (a, b) => Number(b.open) - Number(a.open),
  );
  const page = restaurants.find((r) => r.id === focus);
  const [cart, setCart] = useState<Cart>({}),
    [favorites, fav] = useState<string[]>([]),
    [query, search] = useState(""),
    [category, filter] = useState(0),
    [count, expand] = useState(PER_VIEW),
    [panel, show] = useState(""),
    [selected, select] = useState(""),
    [pending, hold] = useState(""),
    [address, locate] = useState(["", ""]),
    [contact, identify] = useState(["", ""]),
    [orders, list] = useState<TrackedOrder[]>([]),
    [promo, setPromo] = useState(""),
    [note, setNote] = useState(""),
    [later, plan] = useState(0),
    [draft, setDraft] = useState<Order>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [ready, init] = useState(false);
  const [me, setMe, sms] = useAccount();
  const modal = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null);
  const bill = quote(cart, catalog, [], address[0]),
    [near, far] = feeRange(settings),
    short = missing(settings, bill.subtotal),
    shop = restaurants.find((r) => r.id === bill.lines[0]?.restaurant),
    dish = dishes.find((d) => d.id === selected);
  // Heure retenue : celle choisie si elle reste possible, sinon au plus tôt.
  const times = shop?.enabled ? slots(shop.hours) : [];
  const wanted = times.includes(later) ? later : shop?.open ? 0 : times[0] || 0;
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
  // Une notification de suivi ouvre directement les commandes.
  useEffect(() => {
    const read = () => {
      if (location.hash !== "#commandes") return;
      history.replaceState(null, "", location.pathname);
      show("Mes commandes");
    };
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);
  const tracking = panel === "Mes commandes" || panel === "Notifications";
  const { refresh, offline } = usePolling(tracking, list);
  // Avancement de la fidélité, relu à l'ouverture du panier et des commandes.
  const [loyalty, setLoyalty] = useState<Progress | null>(null);
  useEffect(() => {
    if (panel !== "Mon panier" && panel !== "Mes commandes") return;
    api(undefined, "GET", "/api/orders?vue=fidelite").then(
      setLoyalty,
      () => {},
    );
  }, [panel, orders.filter((o) => current(o.events) === "livree").length]);
  const gift =
    loyalty &&
    (loyalty.kind === "delivery"
      ? "la livraison offerte"
      : promoLabel(loyalty) + " sur vos plats");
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
  // Reprend une commande passée, sans les plats qui ne sont plus à la carte.
  const again = (o: Order) =>
    o.lines.reduce<Cart>(
      (next, l) => ({ ...next, ...usable({ [l.id]: l.count }, catalog) }),
      {},
    );
  function reorder(o: Order) {
    if (shop && !confirm("Remplacer votre panier actuel ?")) return;
    setCart(again(o));
    show("Mon panier");
  }
  function browse(value = "", cat = 0) {
    search(value);
    filter(cat);
    expand(PER_VIEW);
    show("");
  }
  function scroll() {
    document.getElementById("plats")?.scrollIntoView({ behavior: "smooth" });
  }
  function change(id: string, delta: number) {
    if (
      shop &&
      dishes.find((d) => d.id === dishOf(id))?.restaurant !== shop.id
    ) {
      select(dishOf(id));
      hold(id);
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
        setPromo("");
        setNote("");
        plan(0);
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
            promo: promo.trim(),
            note: note.trim(),
            wanted,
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
  // Ouvert, ou commandable dès maintenant pour plus tard dans la journée.
  const isOpen = (id: string) =>
    restaurants.some((r) => r.id === id && (r.open || bookable(r)));
  const opening = (id: string) => {
    const r = restaurants.find((x) => x.id === id);
    // Sur sa propre page, l'heure d'ouverture est déjà affichée en haut.
    return !r || r.open || (page && isOpen(id)) ? "" : " · " + shopStatus(r);
  };
  const listed = dishes
    .filter((d) => !page || d.restaurant === page.id)
    .sort(
      (a, b) =>
        Number(!!isOpen(b.restaurant) && b.available) -
        Number(!!isOpen(a.restaurant) && a.available),
    );
  const matches = listed.filter(
    (d) =>
      (!category || d.category === category) &&
      normalize(d.name + " " + nameOf(d.restaurant)).includes(
        normalize(query.trim()),
      ),
  );
  // Sans recherche ni catégorie, la carte est rangée par catégorie : complète
  // chez un restaurant, limitée à neuf plats à l'accueil : ceux à la une, sans
  // les répéter plus bas, puis des catégories de trois plats.
  const top = page ? [] : featuredDishes(catalog);
  const present = [
    ...new Set(listed.filter((d) => !top.includes(d)).map((d) => d.category)),
  ];
  const groups =
    !query.trim() &&
    !category &&
    (page
      ? present.sort((a, b) => a - b)
      : present.slice(0, Math.floor((9 - top.length) / 3)));
  const card = (d: Dish) => (
    <article key={d.id}>
      <button
        className="dish"
        onClick={() => {
          select(d.id);
          show("Détail du plat");
        }}
      >
        <Picture src={d.image} category={d.category} />
        <strong>{d.name}</strong>
        <small>
          {page ? categories[d.category] : nameOf(d.restaurant)}
          {opening(d.restaurant) || (!d.available && " · Épuisé")}
        </small>
        <b>
          {startPrice(d).varies && "Dès "}
          {money(startPrice(d).price)}
        </b>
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
        onClick={() => {
          if (!d.options.length) return change(d.id, 1);
          select(d.id);
          show("Détail du plat");
        }}
      >
        <Plus />
      </button>
    </article>
  );
  const home = () => {
    if (page) location.href = "/";
    else {
      browse();
      window.scrollTo(0, 0);
    }
  };
  function totals(b: ReturnType<typeof quote> & { promo?: string }) {
    return (
      <div className="totals">
        {Object.entries({
          "Sous-total": b.subtotal,
          Livraison: b.delivery,
          Service: b.service,
          ...(b.discount && {
            [b.promo ? "Code " + b.promo : "Fidélité"]: -b.discount,
          }),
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
  const demo = (
    <p className="notice">
      Restaurant d’exemple : les commandes sont des essais, rien n’est livré ni
      à payer.
    </p>
  );
  const basket = (
    <>
      <h2>
        <ShoppingBag /> Mon panier
      </h2>
      <hr />
      {shop ? (
        <>
          <h3>{shop.name}</h3>
          {isSample(shop) && demo}
          {bill.lines.map((l) => (
            <div className="line" key={l.id}>
              <Picture src={l.image} category={l.category} />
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
          <input
            className="promo note"
            aria-label="Précision pour le restaurant"
            placeholder="Précision : sans piment… (facultatif)"
            maxLength={140}
            autoComplete="off"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          {times.length > 0 && (
            <select
              className="promo note"
              aria-label="Heure de livraison"
              value={wanted}
              onChange={(e) => plan(Number(e.target.value))}
            >
              {shop.open && <option value={0}>Livrer dès que possible</option>}
              {times.map((at) => (
                <option key={at} value={at}>
                  Livrer aujourd’hui vers {hour(at)}
                </option>
              ))}
            </select>
          )}
          <input
            className="promo"
            aria-label="Code promo"
            placeholder="Code promo (facultatif)"
            maxLength={20}
            autoCapitalize="characters"
            autoComplete="off"
            value={promo}
            onChange={(e) => setPromo(e.target.value)}
          />
          {totals(bill)}
          {!address[0] && near < far && (
            <small>
              Livraison de {money(near)} à {money(far)} selon le quartier.
            </small>
          )}
          {promo.trim() ? (
            <small>Réduction calculée à l’étape suivante.</small>
          ) : (
            loyalty?.ready && (
              <small>Fidélité : {gift} à l’étape suivante.</small>
            )
          )}
          <button
            className="cta"
            disabled={busy || short > 0 || (!shop.open && !wanted)}
            onClick={() => checkout()}
          >
            {!shop.open && !wanted
              ? "Restaurant fermé"
              : short
                ? `Encore ${money(short)}`
                : "Commander"}
          </button>
          {short > 0 && (
            <small>
              <span>
                Minimum de commande : {money(settings.minimum)} de plats.{" "}
                <a
                  style={{ textDecoration: "underline" }}
                  href={"/restaurant/" + shop.id}
                >
                  Ajouter un plat
                </a>
              </span>
            </small>
          )}
          {settings.eta && !wanted && (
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
          <button className="brand" onClick={home}>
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
          {page ? (
            <div className="shop">
              <Picture src={page.image} />
              <div>
                <h1>{page.name}</h1>
                {page.zone && (
                  <p>
                    <MapPin /> {page.zone}
                  </p>
                )}
                {page.description && <p>{page.description}</p>}
                <strong>
                  {shopStatus(page)}
                  {page.reviews > 0 && " · " + ratingLabel(page)}
                </strong>
                <Share id={page.id} name={page.name} />
              </div>
            </div>
          ) : (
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
          )}
          <div className="filters">
            {categories.map(
              (c, i) =>
                (!i || listed.some((d) => d.category === i)) && (
                  <button
                    key={c}
                    className={category === i ? "active" : ""}
                    onClick={() => browse("", i)}
                  >
                    <Picture
                      src={
                        [
                          "/10.webp",
                          "/0.webp",
                          "/1.webp",
                          "/3.webp",
                          "/4.webp",
                          "/5.webp",
                          "/plat-6.webp",
                          "/plat-18.webp",
                          "/plat-23.webp",
                        ][i] ?? ""
                      }
                      category={i}
                    />
                    {c}
                  </button>
                ),
            )}
          </div>
          {page && isSample(page) && demo}
          {!page && !restaurants.some((r) => r.open) && (
            <p className="notice" role="status">
              {restaurants.some((r) => bookable(r))
                ? "Nos restaurants ouvrent plus tard. Vous pouvez déjà commander pour aujourd’hui."
                : "Nos restaurants sont fermés pour le moment. Parcourez la carte, les commandes rouvriront bientôt."}
            </p>
          )}
          {groups ? (
            <div id="plats">
              {top.length > 0 && (
                <div>
                  <h2>À la une</h2>
                  <div className="grid strip">{top.map(card)}</div>
                </div>
              )}
              {groups.map((c) => {
                const items = listed.filter((d) => d.category === c),
                  rest = items.filter((d) => !top.includes(d)),
                  shown = page ? rest : rest.slice(0, 3);
                return (
                  <div key={c}>
                    <div className="head">
                      <h2>{categories[c]}</h2>
                      {items.length > shown.length && (
                        <button
                          className="ghost"
                          aria-label={"Tout voir : " + categories[c]}
                          onClick={() => {
                            browse("", c);
                            scroll();
                          }}
                        >
                          Tout voir ({items.length})
                        </button>
                      )}
                    </div>
                    <div className={page ? "grid" : "grid strip"}>
                      {shown.map(card)}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <>
              <h2 id="plats">{query ? "Résultats" : categories[category]}</h2>
              <div className="grid">{matches.slice(0, count).map(card)}</div>
              {matches.length > count && (
                <button
                  className="ghost more"
                  onClick={() => expand(count + PER_VIEW)}
                >
                  Voir plus de plats
                </button>
              )}
            </>
          )}
          {!matches.length && (
            <p>
              Aucun plat trouvé.{" "}
              <button onClick={() => browse()}>Tout afficher</button>
            </p>
          )}
          {page ? <ReviewList reviews={reviews} /> : <h2>Nos restaurants</h2>}
        </section>
        <aside>
          {basket}
          {!panel && error}
        </aside>
        {!page && (
          <div className="grid shops">
            {restaurants.map((r) => (
              <a key={r.id} href={"/restaurant/" + r.id}>
                <Picture src={r.image} />
                {r.name}
                <small>
                  {shopStatus(r)}
                  {isSample(r) && " · Exemple"}
                  {r.zone && " · " + r.zone}
                  {r.reviews > 0 && " · " + ratingLabel(r)}
                </small>
              </a>
            ))}
          </div>
        )}
      </main>
      {footer}
      <nav>
        <button onClick={home}>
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
            <Picture
              className="detail"
              src={dish.image}
              category={dish.category}
            />
            <strong>{dish.name}</strong>
            {dish.description && <p>{dish.description}</p>}
            <p>
              {nameOf(dish.restaurant)}
              {settings.eta && " · " + settings.eta}
            </p>
            <p>Allergènes non renseignés : appelez-nous en cas de doute.</p>
            <DishOrder
              key={dish.id}
              dish={dish}
              open={!!isOpen(dish.restaurant)}
              add={(key) => change(key, 1)}
            />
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
                setCart({ [pending]: 1 });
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
                <option key={z} value={z}>
                  {z}
                  {near < far && " · " + money(deliveryFee(settings, z))}
                </option>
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
            {draft.loyalty && !draft.discount && (
              <p>Merci de votre fidélité : livraison offerte.</p>
            )}
            {draft.promo && !draft.discount && (
              <p>Code {draft.promo} : livraison offerte.</p>
            )}
            {draft.wanted && (
              <p>Livraison aujourd’hui vers {hour(draft.wanted)}</p>
            )}
            {draft.note && <p>Précision : {draft.note}</p>}
            {isTrial(draft) ? (
              demo
            ) : (
              <>
                <p>Paiement en espèces à la livraison · Prix garanti 5 min</p>
                <p>
                  Le restaurant peut vous appeler avant de préparer le repas.
                </p>
              </>
            )}
            <button
              className="cta"
              disabled={busy}
              onClick={() => checkout(true)}
            >
              Valider la commande
            </button>
          </>
        )}
        {tracking && orders.length > 0 && <Follow />}
        {panel === "Mes commandes" && loyalty && (
          <p className="notice">
            {loyalty.ready
              ? `Fidélité : vous avez ${gift} sur votre prochaine commande.`
              : `Fidélité : ${loyalty.done} sur ${loyalty.every}. Encore ${loyalty.every - loyalty.done} commande${loyalty.every - loyalty.done > 1 ? "s livrées" : " livrée"} pour avoir ${gift}.`}
          </p>
        )}
        {tracking &&
          (orders.length ? (
            orders.map((o) => (
              <div key={o.id}>
                <hr />
                <strong>
                  {stateLabel(o)} · #{o.id.slice(0, 6)}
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
                      {o.note && (
                        <>
                          <br />
                          Précision : {o.note}
                        </>
                      )}
                    </p>
                    <Timeline order={o} />
                    {o.rider && (
                      <div className="notice rider">
                        <div>
                          <strong>{o.rider.name || "Votre livreur"}</strong>
                          {o.rider.name && <div>Votre livreur</div>}
                          <span>{o.rider.phone}</span>
                        </div>
                        <a className="cta" href={"tel:" + o.rider.phone}>
                          <Phone /> Appeler
                        </a>
                      </div>
                    )}
                    {o.rating ? (
                      <p>
                        Votre note : <Stars value={o.rating} />
                      </p>
                    ) : (
                      current(o.events) === "livree" && (
                        <ReviewForm id={o.id} done={refresh} />
                      )
                    )}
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
                    {!isActive(current(o.events)) &&
                      Object.keys(again(o)).length > 0 && (
                        <button className="ghost" onClick={() => reorder(o)}>
                          {Object.keys(again(o)).length < o.lines.length
                            ? "Reprendre les plats disponibles"
                            : "Commander à nouveau"}
                        </button>
                      )}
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
