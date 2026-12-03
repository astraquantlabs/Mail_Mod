import { db } from "../../database/connection";
import { ensureGuild } from "../../database/repositories/guild-settings";
export function createCase(guildId:string,targetId:string,moderatorId:string,action:string,reason:string):number{
 ensureGuild(guildId);const result=db.query("INSERT INTO moderation_cases(guild_id,target_user_id,moderator_user_id,action,reason) VALUES (?,?,?,?,?)").run(guildId,targetId,moderatorId,action,reason.slice(0,1000));return Number(result.lastInsertRowid);
}
export function listCases(guildId:string,targetId:string,limit=10):Array<{id:number;action:string;reason:string;moderator_user_id:string;created_at:string}>{
 return db.query("SELECT id,action,reason,moderator_user_id,created_at FROM moderation_cases WHERE guild_id=? AND target_user_id=? ORDER BY id DESC LIMIT ?").all(guildId,targetId,Math.min(25,Math.max(1,limit))) as Array<{id:number;action:string;reason:string;moderator_user_id:string;created_at:string}>;
}
export function countRecentAutomodStrikes(guildId:string,targetId:string):number{
 const row=db.query<{count:number},[string,string]>("SELECT COUNT(*) AS count FROM moderation_cases WHERE guild_id=? AND target_user_id=? AND action='automod_strike' AND created_at>=datetime('now','-24 hours')").get(guildId,targetId);return row?.count??0;
}
