import { neon } from "@neondatabase/serverless";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
type Row = Record<string, unknown>;
let db: DatabaseSync;
function local() {
  if (process.env.VERCEL) throw new Error("DATABASE_URL requise sur Vercel");
  if (!db) {
    const file = process.env.YAMI_DB || ".data/demo.db";
    if (file === ".data/demo.db") mkdirSync(".data", { recursive: true });
    db = new DatabaseSync(file);
    db.exec(readFileSync("schema.sql", "utf8"));
  }
  return db;
}
const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;
// Requête commune à PostgreSQL et SQLite, paramètres numérotés $1, $2…
export async function query(
  text: string,
  params: (string | number | null)[] = [],
): Promise<Row[]> {
  if (sql) return (await sql.query(text, params)) as Row[];
  return local()
    .prepare(text.replace(/\$(\d+)/g, "?$1"))
    .all(...params) as Row[];
}
