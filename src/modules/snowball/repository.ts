import { db } from "../../database/connection";
import { ensureGuild } from "../../database/repositories/guild-settings";
export type SnowballStats={coins:number;collected:number;hits:number;misses:number;upgrades:Record<string,number>};
export function getSnowballStats(guildId:string,userId:string):SnowballStats{
 ensureGuild(guildId);const row=db.query<{coins:number;collected:number;hits:number;misses:number;upgrades_json:string},[string,string]>("SELECT * FROM snowball_stats WHERE guild_id=? AND user_id=?").get(guildId,userId);
 return row?{coins:row.coins,collected:row.collected,hits:row.hits,misses:row.misses,upgrades:JSON.parse(row.upgrades_json) as Record<string,number>}:{coins:0,collected:0,hits:0,misses:0,upgrades:{}};
}
export function collectSnowballs(guildId:string,userId:string,now=Date.now()):number{
 ensureGuild(guildId);
 return db.transaction(()=>{
  const row=db.query<{collected:number},[string,string]>("SELECT collected FROM snowball_stats WHERE guild_id=? AND user_id=?").get(guildId,userId);
  const reward=Math.max(1,Math.min(10,10-(row?.collected??0)%10));
  db.query("INSERT INTO snowball_stats(guild_id,user_id,coins,collected) VALUES (?,?,?,1) ON CONFLICT(guild_id,user_id) DO UPDATE SET coins=coins+excluded.coins,collected=collected+1").run(guildId,userId,reward);
  void now;return reward;
 })();
}
export function recordThrow(guildId:string,fromId:string,toId:string,hit:boolean):void{
 ensureGuild(guildId);db.transaction(()=>{
  db.query("INSERT INTO snowball_stats(guild_id,user_id,coins,hits,misses) VALUES (?,?,0,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET hits=hits+excluded.hits,misses=misses+excluded.misses").run(guildId,fromId,hit?1:0,hit?0:1);
  if(hit)db.query("INSERT INTO snowball_stats(guild_id,user_id,coins) VALUES (?,?,1) ON CONFLICT(guild_id,user_id) DO UPDATE SET coins=coins+1").run(guildId,toId);
 })();
}
export function purchaseUpgrade(guildId:string,userId:string,key:string,cost:number):boolean{
 ensureGuild(guildId);return db.transaction(()=>{
  const stats=getSnowballStats(guildId,userId);if(stats.coins<cost)return false;
  const upgrades={...stats.upgrades,[key]:(stats.upgrades[key]??0)+1};
  db.query("UPDATE snowball_stats SET coins=coins-?,upgrades_json=? WHERE guild_id=? AND user_id=?").run(cost,JSON.stringify(upgrades),guildId,userId);return true;
 })();
}
