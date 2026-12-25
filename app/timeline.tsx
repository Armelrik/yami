import type { TrackedOrder } from "../lib/core";
import { hour, labels, path, readyText, type OrderEvent } from "../lib/flow";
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
    <>
      {order.wanted && upcoming.length > 0 && (
        <p>Livraison vers {hour(order.wanted)}</p>
      )}
      <ol className="timeline">
        {done.map((e) => (
          <li
            key={e.status}
            className="done"
            aria-current={e.status === last ? "step" : undefined}
          >
            {e.status === "acceptee" && order.wanted
              ? "Acceptée"
              : labels[e.status]}{" "}
            <time>{hour(e.at)}</time>
          </li>
        ))}
        {upcoming.map((s) => (
          <li key={s}>
            {labels[s]}{" "}
            {s === "prete" && <time>{readyText(order.events)}</time>}
          </li>
        ))}
      </ol>
    </>
  );
}
