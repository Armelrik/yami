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
export type OrderEvent = { status: Status; at: number };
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
    action: "deliver",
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
export function nextMoves(status: Status, role: Role) {
  return (Object.entries(moves) as [Status, Move][])
    .filter(([, m]) => m.from === status && m.role === role)
    .map(([to, m]) => ({ to, label: m.label }));
}
export const isActive = (status: Status) =>
  Object.values(moves).some((m) => m.from === status);
