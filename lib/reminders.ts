import { underLimit } from "./accounts";
import { withinHours, type TrackedOrder } from "./core";
import { current } from "./flow";
import { startAt } from "./later";
const MIN = 60000,
  DAY = 86400000;
// attente : la commande n'a pas de réponse ; debut : il est temps de cuisiner.
export type Reminder = "attente" | "debut";
// Cinq minutes après la commande, ou à l'ouverture si le restaurant est fermé.
export function answerBy(hours: string, now = Date.now()) {
  const soon = now + 5 * MIN;
  if (withinHours(hours, new Date(now))) return soon;
  const [h, m] = hours.split(":").map((n) => parseInt(n));
  const opening = Math.floor(now / DAY) * DAY + (h * 60 + m) * MIN;
  return Math.max(soon, opening);
}
// Heure du rappel à programmer dans l'état actuel de la commande, ou rien.
export function nextReminder(
  order: TrackedOrder,
  hours: string,
  now = Date.now(),
): { kind: Reminder; at: number } | null {
  const status = current(order.events);
  if (status === "recue") return { kind: "attente", at: answerBy(hours, now) };
  if (status === "acceptee" && startAt(order) > now + MIN)
    return { kind: "debut", at: startAt(order) };
  return null;
}
// Au moment prévu, la commande a pu avancer : le rappel n'a alors plus d'objet.
export const stillDue = (kind: Reminder, order: TrackedOrder) =>
  current(order.events) === (kind === "attente" ? "recue" : "acceptee");
// La file peut livrer deux fois le même message : un seul rappel part.
export const firstTime = (kind: Reminder, id: string) =>
  underLimit(`rappel-${kind}:${id}`, 1, 24 * 60);
