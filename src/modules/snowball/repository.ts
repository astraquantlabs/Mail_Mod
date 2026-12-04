import { db } from "../../database/connection";
import { createSnowballRepository } from "./repository-core";

const repository = createSnowballRepository(db);
export const getSnowballStats = repository.getStats;
export const collectSnowballs = repository.collect;
export const recordThrow = repository.recordThrow;
export const purchaseUpgrade = repository.purchaseUpgrade;
export const setSnowballOptOut = repository.setOptOut;
export const snowballLeaderboard = repository.leaderboard;
export { createSnowballRepository } from "./repository-core";
export type { SnowballStats, CollectResult, ThrowResult, UpgradeResult } from "./repository-core";
