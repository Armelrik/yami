import { neon } from "@neondatabase/serverless";
import { readFile } from "node:fs/promises";

if (!process.env.DATABASE_URL) {
  console.error(
    "DATABASE_URL manquante. Configurez Neon avant le déploiement.",
  );
  process.exit(1);
}
const schema = await readFile(
  new URL("../schema.sql", import.meta.url),
  "utf8",
);
// schema.sql ne contient que des instructions DDL simples.
const commands = schema
  .split(";")
  .map((s) => s.trim())
  .filter(Boolean);
try {
  const sql = neon(process.env.DATABASE_URL);
  await sql.transaction([
    ...commands.map((command) => sql.query(command)),
    sql`SELECT id, owner, payload, created, confirmed FROM demo_orders LIMIT 0`,
    sql`SELECT order_id, step, status, at FROM demo_events LIMIT 0`,
    sql`SELECT id, phone, role, restaurant, created FROM accounts LIMIT 0`,
    sql`SELECT token, account_id, expires FROM sessions LIMIT 0`,
    sql`SELECT phone, code, expires, attempts, sent, window_start, window_count FROM login_codes LIMIT 0`,
    sql`SELECT order_id, courier FROM demo_deliveries LIMIT 0`,
  ]);
  console.log("Schéma des commandes vérifié.");
} catch {
  console.error(
    "Échec de l’initialisation Neon. Vérifiez la connexion et les droits sur le schéma.",
  );
  process.exitCode = 1;
}
