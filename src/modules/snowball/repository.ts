import type { Database } from "bun:sqlite";
import { db } from "../../database/connection";
import { snowballCapacity, snowballCollectAmount, snowballCollectCooldown, getUpgradeCost, type SnowballUpgrade } from "./engine";

export type SnowballStats = {
 coins: number; collected: number; hits: number; misses: number; snowballs: number;
 lastCollectAt: number; optedOut: boolean; upgrades: Record<string, number>;
};
export type CollectResult = {
 ok: boolean; reason: "cooldown" | "capacity" | "opted_out" | null;
 amount: number; snowballs: number; nextAvailableAt: number;
};
export type ThrowResult = "ok" | "no_snowballs" | "attacker_opted_out" | "target_opted_out";
export type UpgradeResult = "ok" | "insufficient_funds" | "max_level" | "invalid_upgrade" | "opted_out";

function parseUpgrades(raw: string): Record<string, number> {
 try {
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const safe: Record<string, number> = {};
  for (const [key, value] of Object.entries(parsed)) {
   if (Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= 20) safe[key] = value as number;
  }
  return safe;
 } catch { return {}; }
}

export function createSnowballRepository(database: Database) {
 function ensurePlayer(guildId: string, userId: string): void {
  database.query("INSERT INTO guild_settings(guild_id) VALUES (?) ON CONFLICT(guild_id) DO NOTHING").run(guildId);
  database.query("INSERT INTO snowball_stats(guild_id,user_id) VALUES (?,?) ON CONFLICT(guild_id,user_id) DO NOTHING").run(guildId, userId);
 }
 function getStats(guildId: string, userId: string): SnowballStats {
  ensurePlayer(guildId, userId);
  const row = database.query<{coins:number;collected:number;hits:number;misses:number;snowballs:number;last_collect_at:number;opted_out:number;upgrades_json:string}, [string,string]>(
   "SELECT * FROM snowball_stats WHERE guild_id=? AND user_id=?",
  ).get(guildId, userId);
  if (!row) throw new Error("Snowball stats unavailable");
  return { coins: row.coins, collected: row.collected, hits: row.hits, misses: row.misses,
   snowballs: row.snowballs, lastCollectAt: row.last_collect_at, optedOut: row.opted_out === 1, upgrades: parseUpgrades(row.upgrades_json) };
 }
 function collect(guildId: string, userId: string, now = Date.now()): CollectResult {
  ensurePlayer(guildId, userId);
  return database.transaction(() => {
   const row = database.query<{snowballs:number;last_collect_at:number;opted_out:number;upgrades_json:string}, [string,string]>(
    "SELECT snowballs,last_collect_at,opted_out,upgrades_json FROM snowball_stats WHERE guild_id=? AND user_id=?",
   ).get(guildId, userId);
   if (!row) throw new Error("Snowball player row disappeared during collection.");
   if (row.opted_out) return {ok:false,reason:"opted_out",amount:0,snowballs:row.snowballs,nextAvailableAt:0} satisfies CollectResult;
   const upgrades = parseUpgrades(row.upgrades_json);
   const nextAvailableAt = row.last_collect_at + snowballCollectCooldown(upgrades.warmth ?? 0);
   if (now < nextAvailableAt) return {ok:false,reason:"cooldown",amount:0,snowballs:row.snowballs,nextAvailableAt} satisfies CollectResult;
   const capacity = snowballCapacity(upgrades.pockets ?? 0);
   if (row.snowballs >= capacity) return {ok:false,reason:"capacity",amount:0,snowballs:row.snowballs,nextAvailableAt:now+60_000} satisfies CollectResult;
   const amount = snowballCollectAmount(upgrades.shovel ?? 0, capacity - row.snowballs);
   database.query("UPDATE snowball_stats SET snowballs=snowballs+?,collected=collected+?,last_collect_at=? WHERE guild_id=? AND user_id=?")
    .run(amount, amount, now, guildId, userId);
   return {ok:true,reason:null,amount,snowballs:row.snowballs+amount,nextAvailableAt:now+snowballCollectCooldown(upgrades.warmth ?? 0)} satisfies CollectResult;
  })();
 }
 function recordThrow(guildId: string, fromId: string, toId: string, hit: boolean): ThrowResult {
  if (fromId === toId) return "no_snowballs";
  ensurePlayer(guildId, fromId);
  ensurePlayer(guildId, toId);
  return database.transaction(() => {
   const attacker = database.query<{snowballs:number;opted_out:number}, [string,string]>(
    "SELECT snowballs,opted_out FROM snowball_stats WHERE guild_id=? AND user_id=?",
   ).get(guildId, fromId);
   const target = database.query<{opted_out:number}, [string,string]>(
    "SELECT opted_out FROM snowball_stats WHERE guild_id=? AND user_id=?",
   ).get(guildId, toId);
   if (!attacker || attacker.snowballs < 1) return "no_snowballs";
   if (attacker.opted_out === 1) return "attacker_opted_out";
   if (target?.opted_out === 1) return "target_opted_out";
   database.query("UPDATE snowball_stats SET snowballs=snowballs-1,hits=hits+?,misses=misses+? WHERE guild_id=? AND user_id=? AND snowballs>0")
    .run(hit ? 1 : 0, hit ? 0 : 1, guildId, fromId);
   if (hit) database.query("UPDATE snowball_stats SET coins=coins+1 WHERE guild_id=? AND user_id=?").run(guildId, fromId);
   return "ok";
  })();
 }
 function purchaseUpgrade(guildId: string, userId: string, key: string): UpgradeResult {
  ensurePlayer(guildId, userId);
  return database.transaction(() => {
   const row = database.query<{coins:number;upgrades_json:string;opted_out:number}, [string,string]>(
    "SELECT coins,upgrades_json,opted_out FROM snowball_stats WHERE guild_id=? AND user_id=?",
   ).get(guildId, userId);
   if (!row) return "invalid_upgrade";
   if (row.opted_out) return "opted_out";
   const upgrades = parseUpgrades(row.upgrades_json), level = upgrades[key] ?? 0, cost = getUpgradeCost(key, level);
   if (cost === null) return "max_level";
   if (row.coins < cost) return "insufficient_funds";
   upgrades[key as SnowballUpgrade] = level + 1;
   database.query("UPDATE snowball_stats SET coins=coins-?,upgrades_json=? WHERE guild_id=? AND user_id=?")
    .run(cost, JSON.stringify(upgrades), guildId, userId);
   return "ok";
  })();
 }
 function setOptOut(guildId: string, userId: string, optedOut: boolean): void {
  ensurePlayer(guildId, userId);
  database.query("UPDATE snowball_stats SET opted_out=? WHERE guild_id=? AND user_id=?").run(optedOut ? 1 : 0, guildId, userId);
 }
 function leaderboard(guildId: string, limit = 10): Array<{user_id:string;coins:number;hits:number;misses:number}> {
  return database.query("SELECT user_id,coins,hits,misses FROM snowball_stats WHERE guild_id=? AND opted_out=0 ORDER BY coins DESC,hits DESC LIMIT ?")
   .all(guildId, Math.min(25, Math.max(1, Math.floor(Number.isFinite(limit) ? limit : 10)))) as Array<{user_id:string;coins:number;hits:number;misses:number}>;
 }
 return { getStats, collect, recordThrow, purchaseUpgrade, setOptOut, leaderboard };
}

const repository = createSnowballRepository(db);
export const getSnowballStats = repository.getStats;
export const collectSnowballs = repository.collect;
export const recordThrow = repository.recordThrow;
export const purchaseUpgrade = repository.purchaseUpgrade;
export const setSnowballOptOut = repository.setOptOut;
export const snowballLeaderboard = repository.leaderboard;
