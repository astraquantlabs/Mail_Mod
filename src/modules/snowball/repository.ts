import { db } from "../../database/connection";
import { ensureGuild } from "../../database/repositories/guild-settings";
import { snowballCapacity,snowballCollectAmount,snowballCollectCooldown } from "./engine";
export type SnowballStats={coins:number;collected:number;hits:number;misses:number;snowballs:number;lastCollectAt:number;optedOut:boolean;upgrades:Record<string,number>};
export type CollectResult={ok:boolean;reason:"cooldown"|"capacity"|"opted_out"|null;amount:number;snowballs:number;nextAvailableAt:number};
function ensurePlayer(guildId:string,userId:string):void{ensureGuild(guildId);db.query("INSERT INTO snowball_stats(guild_id,user_id) VALUES (?,?) ON CONFLICT(guild_id,user_id) DO NOTHING").run(guildId,userId);}
export function getSnowballStats(guildId:string,userId:string):SnowballStats{
 ensurePlayer(guildId,userId);const row=db.query<{coins:number;collected:number;hits:number;misses:number;snowballs:number;last_collect_at:number;opted_out:number;upgrades_json:string},[string,string]>("SELECT * FROM snowball_stats WHERE guild_id=? AND user_id=?").get(guildId,userId);
 if(!row)throw new Error("Snowball stats unavailable");return{coins:row.coins,collected:row.collected,hits:row.hits,misses:row.misses,snowballs:row.snowballs,lastCollectAt:row.last_collect_at,optedOut:row.opted_out===1,upgrades:JSON.parse(row.upgrades_json) as Record<string,number>};
}
export function collectSnowballs(guildId:string,userId:string,now=Date.now()):CollectResult{
 ensurePlayer(guildId,userId);return db.transaction(()=>{
  const row=db.query<{snowballs:number;last_collect_at:number;opted_out:number;upgrades_json:string},[string,string]>("SELECT snowballs,last_collect_at,opted_out,upgrades_json FROM snowball_stats WHERE guild_id=? AND user_id=?").get(guildId,userId)!;
  if(row.opted_out)return{ok:false,reason:"opted_out",amount:0,snowballs:row.snowballs,nextAvailableAt:0} satisfies CollectResult;
  const upgrades=JSON.parse(row.upgrades_json) as Record<string,number>,nextAvailableAt=row.last_collect_at+snowballCollectCooldown(upgrades.warmth??0);
  if(now<nextAvailableAt)return{ok:false,reason:"cooldown",amount:0,snowballs:row.snowballs,nextAvailableAt} satisfies CollectResult;
  const capacity=snowballCapacity(upgrades.pockets??0);if(row.snowballs>=capacity)return{ok:false,reason:"capacity",amount:0,snowballs:row.snowballs,nextAvailableAt:now+60_000} satisfies CollectResult;
  const amount=snowballCollectAmount(upgrades.shovel??0,capacity-row.snowballs);
  db.query("UPDATE snowball_stats SET snowballs=snowballs+?,collected=collected+?,last_collect_at=? WHERE guild_id=? AND user_id=?").run(amount,amount,now,guildId,userId);
  return{ok:true,reason:null,amount,snowballs:row.snowballs+amount,nextAvailableAt:now+snowballCollectCooldown(upgrades.warmth??0)} satisfies CollectResult;
 })();
}
export function recordThrow(guildId:string,fromId:string,toId:string,hit:boolean):boolean{
 ensurePlayer(guildId,fromId);ensurePlayer(guildId,toId);return db.transaction(()=>{
  const row=db.query<{snowballs:number;opted_out:number},[string,string]>("SELECT snowballs,opted_out FROM snowball_stats WHERE guild_id=? AND user_id=?").get(guildId,fromId);
  if(!row||row.snowballs<1||row.opted_out===1)return false;
  db.query("UPDATE snowball_stats SET snowballs=snowballs-1,hits=hits+?,misses=misses+? WHERE guild_id=? AND user_id=?").run(hit?1:0,hit?0:1,guildId,fromId);
  if(hit)db.query("UPDATE snowball_stats SET coins=coins+1 WHERE guild_id=? AND user_id=?").run(guildId,fromId);return true;
 })();
}
export function purchaseUpgrade(guildId:string,userId:string,key:string,cost:number):boolean{
 ensurePlayer(guildId,userId);return db.transaction(()=>{
  const row=db.query<{coins:number;upgrades_json:string},[string,string]>("SELECT coins,upgrades_json FROM snowball_stats WHERE guild_id=? AND user_id=?").get(guildId,userId);
  if(!row||row.coins<cost)return false;const upgrades=JSON.parse(row.upgrades_json) as Record<string,number>;upgrades[key]=(upgrades[key]??0)+1;
  db.query("UPDATE snowball_stats SET coins=coins-?,upgrades_json=? WHERE guild_id=? AND user_id=?").run(cost,JSON.stringify(upgrades),guildId,userId);return true;
 })();
}
export function setSnowballOptOut(guildId:string,userId:string,optedOut:boolean):void{ensurePlayer(guildId,userId);db.query("UPDATE snowball_stats SET opted_out=? WHERE guild_id=? AND user_id=?").run(optedOut?1:0,guildId,userId);}
export function snowballLeaderboard(guildId:string,limit=10):Array<{user_id:string;coins:number;hits:number;misses:number}>{
 return db.query("SELECT user_id,coins,hits,misses FROM snowball_stats WHERE guild_id=? AND opted_out=0 ORDER BY coins DESC,hits DESC LIMIT ?").all(guildId,Math.min(25,Math.max(1,limit))) as Array<{user_id:string;coins:number;hits:number;misses:number}>;
}
