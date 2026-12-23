import type { TrackedOrder } from "../lib/core";
import { labels, path, type OrderEvent } from "../lib/flow";
const hour = (at: number) =>
  new Date(at).toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
export default function Timeline({ order }: { order: TrackedOrder }) {
  const done: OrderEvent[] = [
    { status: "recue", at: order.time },
    ...order.events,
  ];
  const last = done[done.length - 1].status;
  // Une commande refusée ou annulée n'a plus d'étapes à venir.
  const upcoming = path.includes(last)
    ? path.slice(path.indexOf(last) + 1)
    : [];
  return (
    <ol className="timeline">
      {done.map((e) => (
        <li
          key={e.status}
          className="done"
          aria-current={e.status === last ? "step" : undefined}
        >
          {labels[e.status]} <time>{hour(e.at)}</time>
        </li>
      ))}
      {upcoming.map((s) => (
        <li key={s}>{labels[s]}</li>
      ))}
    </ol>
  );
}
