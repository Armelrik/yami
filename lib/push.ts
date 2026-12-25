import * as webpush from "web-push";
import type { PushSubscription } from "web-push";
import type { Account } from "./accounts";
import { hash } from "./accounts";
import { money, zoneOf, type Rider, type TrackedOrder } from "./core";
import { query } from "./db";
import { hour, readyText, type Status } from "./flow";
import type { Reminder } from "./reminders";
export type Notice = {
  title: string;
  body: string;
  tag: string;
  url: string;
  // Reste affichée jusqu'au toucher : réservé au personnel.
  urgent?: boolean;
};
// Seuls les services des navigateurs sont appelés, jamais une adresse libre.
const services =
  /^(fcm\.googleapis\.com|([a-z0-9-]+\.)+(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com)$/;
export function parseSubscription(input: any): PushSubscription | null {
  const { endpoint, keys } = input ?? {};
  if (typeof endpoint !== "string" || endpoint.length > 1000) return null;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.port || !services.test(url.hostname))
    return null;
  const size = (v: unknown) =>
    typeof v === "string" && /^[\w-]+={0,2}$/.test(v)
      ? Buffer.from(v, "base64url").length
      : 0;
  if (size(keys?.p256dh) !== 65 || size(keys?.auth) !== 16) return null;
  return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}
// Les clés d'envoi sont créées au premier usage et gardées en base (ligne 3).
export async function pushKeys(): Promise<{
  publicKey: string;
  privateKey: string;
}> {
  const read = () => query("SELECT payload FROM settings WHERE id=3");
  let [row] = await read();
  if (!row) {
    await query(
      "INSERT INTO settings(id,payload) VALUES(3,$1) ON CONFLICT DO NOTHING",
      [JSON.stringify(webpush.generateVAPIDKeys())],
    );
    [row] = await read();
  }
  return JSON.parse(String(row.payload));
}
// Un appareil appartient au dernier compte qui s'y est connecté.
export async function subscribe(
  account: string,
  session: string,
  s: PushSubscription,
) {
  await query(
    `INSERT INTO push_devices(endpoint,account_id,session,keys,created) VALUES($1,$2,$3,$4,$5)
     ON CONFLICT(endpoint) DO UPDATE SET account_id=excluded.account_id,session=excluded.session,keys=excluded.keys`,
    [s.endpoint, account, hash(session), JSON.stringify(s.keys), Date.now()],
  );
}
export const unsubscribe = (account: string, endpoint: string) =>
  query("DELETE FROM push_devices WHERE endpoint=$1 AND account_id=$2", [
    endpoint,
    account,
  ]);
type Row = Record<string, unknown>;
type Deliver = (s: PushSubscription, payload: string) => Promise<unknown>;
async function sender(): Promise<Deliver> {
  const keys = await pushKeys();
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "yami.invalid";
  return (s, payload) =>
    webpush.sendNotification(s, payload, {
      vapidDetails: { subject: "https://" + host, ...keys },
      TTL: 1800,
      urgency: "high",
      timeout: 8000,
    });
}
// Rend le nombre d'appareils joints ; oublie ceux qui n'existent plus.
async function deliver(devices: Row[], notice: Notice, send?: Deliver) {
  if (!devices.length) return 0;
  const go = send ?? (await sender());
  const results = await Promise.all(
    devices.map(async (d) => {
      try {
        await go(
          { endpoint: String(d.endpoint), keys: JSON.parse(String(d.keys)) },
          JSON.stringify(notice),
        );
        return 1;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410)
          for (const table of ["push_devices", "client_devices"])
            await query(`DELETE FROM ${table} WHERE endpoint=$1`, [
              String(d.endpoint),
            ]);
        else console.error("Notification non envoyée", code ?? "réseau");
        return 0;
      }
    }),
  );
  return results.reduce<number>((a, b) => a + b, 0);
}
export async function testDevice(
  account: { id: string; role: string },
  endpoint: string,
  send?: Deliver,
) {
  const devices = await query(
    "SELECT endpoint,keys FROM push_devices WHERE endpoint=$1 AND account_id=$2",
    [endpoint, account.id],
  );
  return deliver(
    devices,
    {
      title: "Yami",
      body: "Les notifications fonctionnent sur cet appareil.",
      tag: "test",
      url: account.role === "admin" ? "/admin" : "/pro",
    },
    send,
  );
}
// Demandes de plats : les administrateurs, ou la cuisine du restaurant.
export async function tellShop(
  restaurant: string,
  to: "admin" | "kitchen",
  body: string,
  send?: Deliver,
) {
  const devices = await query(
    `SELECT p.endpoint,p.keys FROM push_devices p JOIN accounts a ON a.id=p.account_id
     LEFT JOIN staff_access s ON s.account_id=a.id
     WHERE a.role=$1 AND ($1='admin' OR s.restaurant_id=$2)`,
    [to, restaurant],
  );
  return deliver(
    devices,
    {
      title: to === "admin" ? "Plats à valider" : "Votre carte",
      body,
      tag: "carte-" + restaurant,
      url: to === "admin" ? "/admin#restaurants/valider" : "/pro#carte",
    },
    send,
  );
}
type Found = { order: TrackedOrder; restaurant: string; courier?: string };
// Prévient ceux qui doivent agir, sauf l'auteur du changement. Ni nom, ni
// téléphone, ni repère du client : le message s'affiche écran verrouillé.
export async function announce(
  { order, restaurant, courier }: Found,
  status: Status,
  actor?: string,
  send?: Deliver,
) {
  const shop = order.restaurantName,
    number = "#" + order.id.slice(0, 6),
    when = order.wanted ? ` · pour ${hour(order.wanted)}` : "";
  const messages: Partial<Record<Status, [string, string]>> = {
    recue: ["Nouvelle commande", `${shop} · ${money(order.total)}${when}`],
    prete: ["Commande à livrer", `${shop} → ${zoneOf(order.address)}${when}`],
    refusee: ["Commande refusée", `${shop} · ${number}`],
    annulee: ["Commande annulée", `${shop} · ${number}`],
  };
  const message = messages[status];
  if (!message) return 0;
  const kitchen = status === "recue" || status === "annulee",
    riders = status === "prete";
  const devices = await query(
    `SELECT p.endpoint,p.keys,a.id,a.role FROM push_devices p JOIN accounts a ON a.id=p.account_id
     LEFT JOIN staff_access s ON s.account_id=a.id
     WHERE a.id<>$1 AND ((a.role='kitchen' AND s.restaurant_id=$2 AND $3=1) OR (a.role='courier' AND ($4=1 OR a.id=$5)) OR (a.role='admin' AND $4=0))`,
    [
      actor ?? "",
      restaurant,
      Number(kitchen),
      Number(riders),
      status === "annulee" ? (courier ?? "") : "",
    ],
  );
  const [title, body] = message;
  const to = (url: string, list: Row[]) =>
    deliver(list, { title, body, tag: order.id, url, urgent: true }, send);
  const [a, b] = await Promise.all([
    to(
      "/admin#commandes",
      devices.filter((d) => d.role === "admin"),
    ),
    to(
      "/pro#commandes",
      devices.filter((d) => d.role !== "admin"),
    ),
  ]);
  return a + b;
}
// Rappel au restaurant ; une commande sans réponse prévient aussi Yami.
export async function remind(
  { order, restaurant }: Found,
  kind: Reminder,
  send?: Deliver,
) {
  const devices = await query(
    `SELECT p.endpoint,p.keys,a.role FROM push_devices p JOIN accounts a ON a.id=p.account_id
     LEFT JOIN staff_access s ON s.account_id=a.id
     WHERE (a.role='kitchen' AND s.restaurant_id=$1) OR (a.role='admin' AND $2=1)`,
    [restaurant, Number(kind === "attente")],
  );
  const when = order.wanted ? ` · pour ${hour(order.wanted)}` : "",
    number = "#" + order.id.slice(0, 6);
  const notice = {
    title:
      kind === "attente"
        ? "Une commande attend votre réponse"
        : "À préparer maintenant",
    body: `${order.restaurantName} · ${number}${when}`,
    tag: order.id,
    urgent: true,
  };
  const [a, b] = await Promise.all(
    [true, false].map((admin) =>
      deliver(
        devices.filter((d) => (d.role === "admin") === admin),
        { ...notice, url: admin ? "/admin#commandes" : "/pro#commandes" },
        send,
      ),
    ),
  );
  return a + b;
}
// Suivi d'une commande par son client, sur les appareils où il l'a demandé.
export async function follow(owner: string, s: PushSubscription) {
  await query(
    `INSERT INTO client_devices(endpoint,owner,keys,created) VALUES($1,$2,$3,$4)
     ON CONFLICT(endpoint) DO UPDATE SET owner=excluded.owner,keys=excluded.keys,created=excluded.created`,
    [s.endpoint, owner, JSON.stringify(s.keys), Date.now()],
  );
}
export const unfollow = (owner: string, endpoint: string) =>
  query("DELETE FROM client_devices WHERE endpoint=$1 AND owner=$2", [
    endpoint,
    owner,
  ]);
export async function tellClient(
  {
    order,
    owner,
    rider,
  }: { order: TrackedOrder; owner: string; rider?: Rider },
  status: Status | "retard",
  send?: Deliver,
) {
  const shop = order.restaurantName,
    ready = readyText(order.events);
  const messages: Partial<Record<typeof status, [string, string]>> = {
    retard: [
      "Un peu plus de temps",
      `${shop} a pris du retard. Votre commande sera prête ${ready}.`,
    ],
    acceptee: [
      "Commande acceptée",
      order.wanted
        ? `${shop} vous livrera vers ${hour(order.wanted)}.`
        : `${shop} prépare votre commande.${ready && ` Elle sera prête ${ready}.`}`,
    ],
    en_route: [
      "Votre commande arrive",
      `${rider?.name ? rider.name + " arrive" : "Le livreur est parti"} de ${shop}. Préparez ${money(order.total)}.`,
    ],
    livree: ["Commande livrée", `Bon appétit ! Donnez votre avis sur ${shop}.`],
    refusee: ["Commande refusée", `${shop} ne peut pas la préparer.`],
    annulee: ["Commande annulée", `Votre commande ${shop} a été annulée.`],
  };
  const message = messages[status];
  if (!message) return 0;
  const devices = await query(
    "SELECT endpoint,keys FROM client_devices WHERE owner=$1",
    [owner],
  );
  return deliver(
    devices,
    {
      title: message[0],
      body: message[1],
      tag: "suivi-" + order.id,
      url: "/#commandes",
    },
    send,
  );
}
