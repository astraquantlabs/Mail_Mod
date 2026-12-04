import { db } from "../../database/connection";
import { createGameLeaderboardRepository } from "./leaderboard-core";

const repository = createGameLeaderboardRepository(db);
export const recordGameResult = repository.record;
export const gameLeaderboard = repository.leaderboard;
export { createGameLeaderboardRepository } from "./leaderboard-core";
export type { GameOutcome, GameLeaderboardRow } from "./leaderboard-core";
