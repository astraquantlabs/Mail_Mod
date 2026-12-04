import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { createSnowballRepository } from "../src/modules/snowball/repository-core";

function createDatabase(): Database {
 const database = new Database(":memory:", { strict: true });
 database.exec("CREATE TABLE guild_settings(guild_id TEXT PRIMARY KEY)");
 database.exec("CREATE TABLE snowball_stats(guild_id TEXT NOT NULL,user_id TEXT NOT NULL,coins INTEGER NOT NULL DEFAULT 0,collected INTEGER NOT NULL DEFAULT 0,hits INTEGER NOT NULL DEFAULT 0,misses INTEGER NOT NULL DEFAULT 0,upgrades_json TEXT NOT NULL DEFAULT '{}',snowballs INTEGER NOT NULL DEFAULT 0,last_collect_at INTEGER NOT NULL DEFAULT 0,opted_out INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(guild_id,user_id))");
 return database;
}

describe("Snowball SQLite atomicity and load behavior", () => {
 test("only one collection succeeds across a high-volume request burst", () => {
  const database = createDatabase();
  try {
   const repository = createSnowballRepository(database);
   const results = Array.from({ length: 1_000 }, () => repository.collect("guild", "player", 100_000));
   expect(results.filter(result => result.ok)).toHaveLength(1);
   expect(repository.getStats("guild", "player").snowballs).toBe(3);
   expect(repository.getStats("guild", "player").collected).toBe(3);
  } finally { database.close(); }
 });

 test("repeated throws cannot overdraw the snowball inventory", () => {
  const database = createDatabase();
  try {
   const repository = createSnowballRepository(database);
   database.query("INSERT INTO guild_settings(guild_id) VALUES ('guild')").run();
   database.query("INSERT INTO snowball_stats(guild_id,user_id,snowballs) VALUES ('guild','player',25)").run();
   const results = Array.from({ length: 1_000 }, (_, index) => repository.recordThrow("guild", "player", "target-" + index, true));
   expect(results.filter(result => result === "ok")).toHaveLength(25);
   const stats = repository.getStats("guild", "player");
   expect(stats.snowballs).toBe(0);
   expect(stats.hits).toBe(25);
   expect(stats.coins).toBe(25);
  } finally { database.close(); }
 });

 test("does not create target rows when a throw is rejected for empty inventory", () => {
  const database = createDatabase();
  try {
   const repository = createSnowballRepository(database);
   expect(repository.recordThrow("guild", "empty-player", "unrelated-target", true)).toBe("no_snowballs");
   const target = database.query("SELECT user_id FROM snowball_stats WHERE guild_id=? AND user_id=?").get("guild", "unrelated-target");
   expect(target).toBeNull();
  } finally { database.close(); }
 });
 test("opted-out targets are not initialized into an unintended participating state", () => {
  const database = createDatabase();
  try {
   const repository = createSnowballRepository(database);
   repository.setOptOut("guild", "target", true);
   database.query("INSERT INTO snowball_stats(guild_id,user_id,snowballs) VALUES ('guild','attacker',1)").run();
   expect(repository.recordThrow("guild", "attacker", "target", true)).toBe("target_opted_out");
   expect(repository.getStats("guild", "attacker").snowballs).toBe(1);
  } finally { database.close(); }
 });
});
