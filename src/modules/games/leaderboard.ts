import type { Database } from "bun:sqlite";
import { db } from "../../database/connection";

export type GameOutcome = "win" | "loss" | "draw";
export type GameLeaderboardRow = { user_id: string; wins: number; losses: number; draws: number };

export function createGameLeaderboardRepository(database: Database) {
 function record(guildId: string, userId: string, game: string, outcome: GameOutcome): void {
  if (!guildId || !userId || !/^[a-z0-9_-]{1,32}$/u.test(game)) throw new TypeError("Invalid game result identity.");
  database.transaction(() => {
   database.query("INSERT INTO guild_settings(guild_id) VALUES (?) ON CONFLICT(guild_id) DO NOTHING").run(guildId);
   database.query("INSERT INTO game_stats(guild_id,user_id,game,wins,losses,draws) VALUES (?,?,?,?,?,?) ON CONFLICT(guild_id,user_id,game) DO UPDATE SET wins=wins+excluded.wins,losses=losses+excluded.losses,draws=draws+excluded.draws")
    .run(guildId, userId, game, outcome === "win" ? 1 : 0, outcome === "loss" ? 1 : 0, outcome === "draw" ? 1 : 0);
  })();
 }
 function leaderboard(guildId: string, limit = 10): GameLeaderboardRow[] {
  const safeLimit = Math.min(25, Math.max(1, Math.floor(Number.isFinite(limit) ? limit : 10)));
  return database.query("SELECT user_id,SUM(wins) AS wins,SUM(losses) AS losses,SUM(draws) AS draws FROM game_stats WHERE guild_id=? GROUP BY user_id ORDER BY wins DESC,draws DESC,losses ASC LIMIT ?")
   .all(guildId, safeLimit) as GameLeaderboardRow[];
 }
 return { record, leaderboard };
}
const repository = createGameLeaderboardRepository(db);
export const recordGameResult = repository.record;
export const gameLeaderboard = repository.leaderboard;
