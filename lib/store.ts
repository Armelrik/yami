import { neon } from "@neondatabase/serverless";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import type { Order } from "./core";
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
export async function history(owner: string): Promise<Order[]> {
  const rows = sql
    ? await sql`SELECT payload,confirmed FROM demo_orders WHERE owner=${owner} AND confirmed IS NOT NULL ORDER BY confirmed DESC LIMIT 30`
    : local()
        .prepare(
          "SELECT payload,confirmed FROM demo_orders WHERE owner=? AND confirmed IS NOT NULL ORDER BY confirmed DESC LIMIT 30",
        )
        .all(owner);
  return rows.map((r) => ({
    ...(typeof r.payload === "string"
      ? JSON.parse(r.payload)
      : (r.payload as Order)),
    time: Number(r.confirmed),
  }));
}
