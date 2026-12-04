import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { createGameLeaderboardRepository } from "../src/modules/games/leaderboard-core";

describe("persistent game leaderboard", () => {
 test("records wins, losses, and draws across games for a user", () => {
  const database = new Database(":memory:", { strict: true });
  try {
   database.exec("CREATE TABLE guild_settings(guild_id TEXT PRIMARY KEY)");
   database.exec("CREATE TABLE game_stats(guild_id TEXT NOT NULL,user_id TEXT NOT NULL,game TEXT NOT NULL,wins INTEGER NOT NULL DEFAULT 0,losses INTEGER NOT NULL DEFAULT 0,draws INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(guild_id,user_id,game))");
   const repo = createGameLeaderboardRepository(database);
   repo.record("guild-1", "user-1", "all", "win");
   repo.record("guild-1", "user-1", "all", "draw");
   repo.record("guild-1", "user-2", "all", "win");
   repo.record("guild-1", "user-1", "all", "loss");
   expect(repo.leaderboard("guild-1")).toEqual([
    { user_id: "user-1", wins: 1, losses: 1, draws: 1 },
    { user_id: "user-2", wins: 1, losses: 0, draws: 0 },
   ]);
  } finally { database.close(); }
 });
 test("keeps guild leaderboards isolated and clamps result limits", () => {
  const database = new Database(":memory:", { strict: true });
  try {
   database.exec("CREATE TABLE guild_settings(guild_id TEXT PRIMARY KEY)");
   database.exec("CREATE TABLE game_stats(guild_id TEXT NOT NULL,user_id TEXT NOT NULL,game TEXT NOT NULL,wins INTEGER NOT NULL DEFAULT 0,losses INTEGER NOT NULL DEFAULT 0,draws INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(guild_id,user_id,game))");
   const repo = createGameLeaderboardRepository(database);
   repo.record("guild-1", "user-1", "all", "win");
   expect(repo.leaderboard("guild-2")).toEqual([]);
   expect(repo.leaderboard("guild-1", 0)).toHaveLength(1);
   expect(() => repo.record("guild-1", "user-1", "bad game", "win")).toThrow();
  } finally { database.close(); }
 });
});
