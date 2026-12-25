import type { Role, Action } from "./access";
// Cycle de vie d'une commande confirmée : chaque transition appartient à un rôle.
export const labels = {
  recue: "Commande reçue",
  acceptee: "En préparation",
  prete: "Prête",
  en_route: "En livraison",
  livree: "Livrée",
  refusee: "Refusée par le restaurant",
  annulee: "Annulée",
};
export type Status = keyof typeof labels;
// ready : heure prévue de fin de préparation, donnée en acceptant.
export type OrderEvent = { status: Status; at: number; ready?: number };
export const delays = [15, 30, 45];
export const hour = (at: number) =>
  new Date(at).toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Ouagadougou",
  });
// Annonce tant que la commande se prépare ; une heure dépassée n'est plus donnée.
export function readyText(events: OrderEvent[], now = Date.now()) {
  const last = events.at(-1);
  if (last?.status !== "acceptee" || !last.ready) return "";
  return last.ready > now
    ? "vers " + hour(last.ready)
    : "d’un moment à l’autre";
}
// Dix minutes de plus, comptées de maintenant si l'heure est déjà passée ; null
// si la commande ne se prépare plus ou après deux heures de préparation. Une
// commande pour plus tard compte ces deux heures depuis l'heure demandée.
export function postponed(events: OrderEvent[], now = Date.now(), wanted = 0) {
  const last = events.at(-1);
  if (last?.status !== "acceptee") return null;
  const ready = Math.max(last.ready ?? 0, now) + 10 * 60000;
  return ready <= Math.max(last.at, wanted) + 120 * 60000 ? ready : null;
}
export const path: Status[] = [
  "recue",
  "acceptee",
  "prete",
  "en_route",
  "livree",
];
type Move = { from: Status; role: Role; action: Action; label: string };
export const moves: Partial<Record<Status, Move>> = {
  acceptee: {
    from: "recue",
    role: "kitchen",
    action: "prepare",
    label: "Accepter",
  },
  refusee: {
    from: "recue",
    role: "kitchen",
    action: "prepare",
    label: "Refuser",
  },
  annulee: {
    from: "recue",
    role: "client",
    action: "cancel",
    label: "Annuler",
  },
  prete: {
    from: "acceptee",
    role: "kitchen",
    action: "prepare",
    label: "Marquer prête",
  },
  en_route: {
    from: "prete",
    role: "courier",
    action: "take",
    label: "Récupérer la commande",
  },
  livree: {
    from: "en_route",
    role: "courier",
    action: "deliver",
    label: "Marquer livrée",
  },
};
export const current = (events: OrderEvent[]): Status =>
  events.at(-1)?.status ?? "recue";
export const isActive = (status: Status) =>
  Object.values(moves).some((m) => m.from === status);
// L'administrateur peut tout faire avancer, et annuler une commande en cours.
export function allowed(role: Role, from: Status, to: Status) {
  const move = moves[to];
  if (!move) return false;
  if (role === "admin" && to === "annulee") return isActive(from);
  return move.from === from && (role === "admin" || move.role === role);
}
export function nextMoves(status: Status, role: Role) {
  return (Object.entries(moves) as [Status, Move][])
    .filter(([to]) => allowed(role, status, to))
    .map(([to, m]) => ({ to, label: m.label }));
}
