import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { migrateDatabase } from "../src/database/migrate";

const migrationPaths = [
  "../src/database/migrations/001_core.sql",
  "../src/database/migrations/002_translation_usage.sql",
  "../src/database/migrations/003_feature_state.sql",
  "../src/database/migrations/004_modmail_workflows.sql",
  "../src/database/migrations/005_modmail_open_ticket_guard.sql",
  "../src/database/migrations/006_modmail_inactivity.sql",
  "../src/database/migrations/007_modmail_snippets.sql",
  "../src/database/migrations/008_modmail_feedback.sql",
  "../src/database/migrations/009_modmail_retention.sql",
  "../src/database/migrations/010_game_sessions.sql",
  "../src/database/migrations/011_repair_required_tables.sql",
];

function migratedDatabase(): Database {
  const db = new Database(":memory:", { strict: true });
  db.exec("PRAGMA foreign_keys = ON;");
  return db;
}

describe("SQLite migrations", () => {
  test("all eleven numbered migrations apply cleanly to a fresh database", async () => {
    const db = migratedDatabase();
    try {
      for (const path of migrationPaths) db.exec(await Bun.file(new URL(path, import.meta.url)).text());
      const tables = db.query<{ name: string }, []>("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name);
      expect(tables).toContain("guild_settings");
      expect(tables).toContain("modmail_blocks");
      expect(tables).toContain("translation_user_usage");
      expect(tables).toContain("modmail_snippets");
      expect(tables).toContain("modmail_feedback");
      expect(tables).toContain("game_sessions");
      const snowballColumns = db.query<{ name: string }, []>("PRAGMA table_info(snowball_stats)").all().map(row => row.name);
      expect(snowballColumns).toContain("snowballs");
      expect(snowballColumns).toContain("last_collect_at");
      expect(snowballColumns).toContain("opted_out");
      const ticketColumns = db.query<{ name: string }, []>("PRAGMA table_info(modmail_tickets)").all().map(row => row.name);
      expect(ticketColumns).toContain("priority");
      expect(ticketColumns).toContain("last_activity_at");
      expect(ticketColumns).toContain("inactivity_warned_at");
      const guildColumns = db.query<{ name: string }, []>("PRAGMA table_info(guild_settings)").all().map(row => row.name);
      expect(guildColumns).toContain("modmail_retention_days");
      const indexes = db.query<{ name: string }, []>("SELECT name FROM sqlite_master WHERE type='index'").all().map(row => row.name);
      expect(indexes).toContain("idx_modmail_single_open_ticket");
      expect(indexes).toContain("idx_modmail_unique_channel");
      expect(indexes).toContain("idx_game_sessions_expiry");
    } finally {
      db.close();
    }
  });

  test("repairs required tables when old migration history says they were already applied", async () => {
    const db = migratedDatabase();
    try {
      db.exec("CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
      const markApplied = db.query("INSERT INTO schema_migrations(version) VALUES (?)");
      for (let version = 1; version <= 10; version++) markApplied.run(version);

      await migrateDatabase(db);

      const tables = db.query<{ name: string }, []>("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name);
      expect(tables).toContain("guild_settings");
      expect(tables).toContain("game_sessions");
      const guildColumns = db.query<{ name: string }, []>("PRAGMA table_info(guild_settings)").all().map(row => row.name);
      expect(guildColumns).toContain("modmail_retention_days");
      const sessionIndexes = db.query<{ name: string }, []>("SELECT name FROM sqlite_master WHERE type='index'").all().map(row => row.name);
      expect(sessionIndexes).toContain("idx_game_sessions_expiry");
    } finally {
      db.close();
    }
  });

  test("partial unique index permits only one open ticket per user and server", async () => {
    const db = migratedDatabase();
    try {
      for (const path of migrationPaths) db.exec(await Bun.file(new URL(path, import.meta.url)).text());
      db.query("INSERT INTO guild_settings(guild_id) VALUES (?)").run("guild-1");
      const insert = db.query("INSERT INTO modmail_tickets(guild_id,user_id,channel_id) VALUES (?,?,?)");
      insert.run("guild-1", "user-1", "channel-1");
      expect(() => insert.run("guild-1", "user-1", "channel-2")).toThrow();
      insert.run("guild-1", "user-2", "channel-3");
    } finally {
      db.close();
    }
  });

  test("retention policy enforces its supported range", async () => {
    const db = migratedDatabase();
    try {
      for (const path of migrationPaths) db.exec(await Bun.file(new URL(path, import.meta.url)).text());
      db.query("INSERT INTO guild_settings(guild_id) VALUES (?)").run("guild-1");
      db.query("UPDATE guild_settings SET modmail_retention_days=? WHERE guild_id=?").run(30, "guild-1");
      expect(() => db.query("UPDATE guild_settings SET modmail_retention_days=? WHERE guild_id=?").run(10, "guild-1")).toThrow();
      expect(() => db.query("UPDATE guild_settings SET modmail_retention_days=? WHERE guild_id=?").run(366, "guild-1")).toThrow();
    } finally {
      db.close();
    }
  });
});
