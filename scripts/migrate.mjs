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
// schema.sql ne contient que des instructions simples, sans « ; » dans les textes.
const commands = schema
  .split(";")
  .map((s) => s.trim())
  .filter(Boolean);
try {
  const sql = neon(process.env.DATABASE_URL);
  await sql.transaction([
    ...commands.map((command) => sql.query(command)),
    sql`SELECT id, owner, restaurant, customer, phone, address, payload, created, confirmed FROM orders LIMIT 0`,
    sql`SELECT order_id, step, status, at FROM order_events LIMIT 0`,
    sql`SELECT account_id, password, restaurant_id FROM staff_access LIMIT 0`,
    sql`SELECT id, restaurant, name, price, category, image, available, archived, description FROM dishes LIMIT 0`,
  ]);
  console.log("Schéma vérifié.");
} catch {
  console.error(
    "Échec de l’initialisation Neon. Vérifiez la connexion et les droits sur le schéma.",
  );
  process.exitCode = 1;
}
