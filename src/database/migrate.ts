import { db } from "./connection";
db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
const applied = db.query("SELECT version FROM schema_migrations WHERE version = 1").get();
if (!applied) {
  const sql = await Bun.file(new URL("./migrations/001_core.sql", import.meta.url)).text();
  db.transaction(() => { db.exec(sql); db.query("INSERT INTO schema_migrations(version) VALUES (1)").run(); })();
}
