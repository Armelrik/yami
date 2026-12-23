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
    // SQLite ignore ADD COLUMN IF NOT EXISTS : la colonne est ajoutée si besoin.
    for (const command of readFileSync("schema.sql", "utf8").split(";")) {
      const column = command.match(
        /ALTER TABLE (\w+) ADD COLUMN IF NOT EXISTS (\w+)/,
      );
      if (!column) db.exec(command);
      else if (
        !db
          .prepare("SELECT 1 FROM pragma_table_info(?) WHERE name=?")
          .get(column[1], column[2])
      )
        db.exec(command.replace("IF NOT EXISTS ", ""));
    }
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
