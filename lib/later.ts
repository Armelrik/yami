import { withinHours, type Restaurant } from "./core";
import { current, labels, type OrderEvent } from "./flow";
const MIN = 60000,
  HALF = 30 * MIN,
  HOUR = 60 * MIN,
  DAY = 24 * HOUR;
// Heures de livraison proposées aujourd'hui, par demi-heure : une heure au
// moins après maintenant et après l'ouverture, au plus tard à la fermeture.
export function slots(hours: string, now = Date.now()) {
  const list: number[] = [],
    midnight = (Math.floor(now / DAY) + 1) * DAY;
  for (
    let at = Math.ceil((now + HOUR) / HALF) * HALF;
    at < midnight;
    at += HALF
  )
    if (
      withinHours(hours, new Date(at - HOUR)) &&
      withinHours(hours, new Date(at - MIN))
    )
      list.push(at);
  return list;
}
// Le client a pu garder son panier ouvert quelques minutes.
export const validSlot = (hours: string, at: unknown, now = Date.now()) =>
  typeof at === "number" && slots(hours, now - 10 * MIN).includes(at);
// Fermé à cette heure, mais commandable pour plus tard dans la journée.
export const bookable = (
  { enabled, open, hours }: Pick<Restaurant, "enabled" | "open" | "hours">,
  now = Date.now(),
) => enabled && !open && slots(hours, now).length > 0;
// Le repas doit être prêt une demi-heure avant la livraison demandée ; accepté
// tard, il l'est au plus tôt dans un quart d'heure.
export const readyFor = (wanted: number, now = Date.now()) =>
  Math.max(wanted - HALF, now + 15 * MIN);
type Planned = { time: number; wanted?: number; events: OrderEvent[] };
// Une commande acceptée pour plus tard attend une heure avant la livraison.
export const startAt = ({ time, wanted, events }: Planned) =>
  wanted && current(events) === "acceptee"
    ? Math.max(time, wanted - HOUR)
    : time;
export const waits = (o: Planned, now = Date.now()) => startAt(o) > now;
export const stateLabel = (o: Planned) =>
  waits(o) ? "Acceptée" : labels[current(o.events)];
