import { neon } from "@neondatabase/serverless";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import type { Order, TrackedOrder } from "./core";
import type { OrderEvent, Status } from "./flow";
let db: DatabaseSync;
function local() {
  if (process.env.VERCEL) throw new Error("DATABASE_URL requise sur Vercel");
  if (!db) {
    mkdirSync(".data", { recursive: true });
    db = new DatabaseSync(".data/demo.db");
    db.exec(readFileSync("schema.sql", "utf8"));
  }
  return db;
}
const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;
export async function save(owner: string, o: Order) {
  const data = JSON.stringify(o);
  if (sql)
    await sql`INSERT INTO demo_orders(id,owner,payload,created) VALUES(${o.id},${owner},${data}::jsonb,${o.time})`;
  else
    local()
      .prepare(
        "INSERT INTO demo_orders(id,owner,payload,created) VALUES(?,?,?,?)",
      )
      .run(o.id, owner, data, o.time);
}
export async function confirmOrder(owner: string, id: string) {
  const now = Date.now(),
    limit = now - 300000;
  const rows = sql
    ? await sql`UPDATE demo_orders SET confirmed=coalesce(confirmed,${now}) WHERE owner=${owner} AND id=${id} AND (confirmed IS NOT NULL OR created>=${limit}) RETURNING id`
    : local()
        .prepare(
          "UPDATE demo_orders SET confirmed=coalesce(confirmed,?) WHERE owner=? AND id=? AND (confirmed IS NOT NULL OR created>=?) RETURNING id",
        )
        .all(now, owner, id, limit);
  return rows.length > 0;
}
export async function history(owner: string): Promise<TrackedOrder[]> {
  const [rows, steps] = sql
    ? await Promise.all([
        sql`SELECT id,payload,confirmed FROM demo_orders WHERE owner=${owner} AND confirmed IS NOT NULL ORDER BY confirmed DESC LIMIT 30`,
        sql`SELECT e.order_id,e.status,e.at FROM demo_events e JOIN demo_orders o ON o.id=e.order_id WHERE o.owner=${owner} ORDER BY e.step`,
      ])
    : [
        local()
          .prepare(
            "SELECT id,payload,confirmed FROM demo_orders WHERE owner=? AND confirmed IS NOT NULL ORDER BY confirmed DESC LIMIT 30",
          )
          .all(owner),
        local()
          .prepare(
            "SELECT e.order_id,e.status,e.at FROM demo_events e JOIN demo_orders o ON o.id=e.order_id WHERE o.owner=? ORDER BY e.step",
          )
          .all(owner),
      ];
  return rows.map((r) => ({
    ...(typeof r.payload === "string"
      ? JSON.parse(r.payload)
      : (r.payload as Order)),
    time: Number(r.confirmed),
    events: toEvents(steps.filter((e) => e.order_id === r.id)),
  }));
}
const toEvents = (rows: Record<string, unknown>[]): OrderEvent[] =>
  rows.map((e) => ({ status: e.status as Status, at: Number(e.at) }));
export async function find(
  owner: string,
  id: string,
): Promise<TrackedOrder | undefined> {
  const [rows, steps] = sql
    ? await Promise.all([
        sql`SELECT payload,confirmed FROM demo_orders WHERE owner=${owner} AND id=${id} AND confirmed IS NOT NULL`,
        sql`SELECT status,at FROM demo_events WHERE order_id=${id} ORDER BY step`,
      ])
    : [
        local()
          .prepare(
            "SELECT payload,confirmed FROM demo_orders WHERE owner=? AND id=? AND confirmed IS NOT NULL",
          )
          .all(owner, id),
        local()
          .prepare(
            "SELECT status,at FROM demo_events WHERE order_id=? ORDER BY step",
          )
          .all(id),
      ];
  const r = rows[0];
  if (!r) return;
  return {
    ...(typeof r.payload === "string"
      ? JSON.parse(r.payload)
      : (r.payload as Order)),
    time: Number(r.confirmed),
    events: toEvents(steps),
  };
}
// La clé (order_id, step) arbitre deux transitions simultanées : une seule passe.
export async function advance(id: string, step: number, event: OrderEvent) {
  const rows = sql
    ? await sql`INSERT INTO demo_events(order_id,step,status,at) VALUES(${id},${step},${event.status},${event.at}) ON CONFLICT DO NOTHING RETURNING step`
    : local()
        .prepare(
          "INSERT INTO demo_events(order_id,step,status,at) VALUES(?,?,?,?) ON CONFLICT DO NOTHING RETURNING step",
        )
        .all(id, step, event.status, event.at);
  return rows.length > 0;
}
