import { AuditLogEvent,Events,PermissionFlagsBits,type Client,type Guild,type GuildAuditLogsEntry,type GuildMember,type Role } from "discord.js";
import { isAllowlisted,recordSecurityEvent } from "../../database/repositories/security";
import { getGuildSettings } from "../../database/repositories/guild-settings";
import { logger } from "../../core/logger";
const windows=new Map<string,number[]>(),seenEntries=new Map<string,number>();
const HIGH_RISK=[PermissionFlagsBits.Administrator,PermissionFlagsBits.ManageGuild,PermissionFlagsBits.ManageRoles,PermissionFlagsBits.ManageChannels,PermissionFlagsBits.BanMembers,PermissionFlagsBits.KickMembers];
function hasNewDangerousPermissions(oldRole:Role,newRole:Role):boolean{return HIGH_RISK.some(permission=>!oldRole.permissions.has(permission)&&newRole.permissions.has(permission));}
async function inspect(guild:Guild,type:AuditLogEvent,targetId?:string):Promise<void>{
 const settings=getGuildSettings(guild.id);if(settings.securityMode==="off")return;
 const limit=settings.securityMode==="strict"?3:4,windowMs=settings.securityMode==="strict"?8_000:12_000;
 const logs=await guild.fetchAuditLogs({type,limit:5}).catch(error=>{logger.warn({err:error,guildId:guild.id},"Anti-nuke cannot read audit logs; check View Audit Log permission");return null;});if(!logs)return;
 const entry=logs.entries.find((item:GuildAuditLogsEntry)=>item.createdTimestamp>Date.now()-15_000&&(!targetId||item.targetId===targetId));
 if(!entry?.id||!entry.executorId||entry.executorId===guild.client.user?.id)return;
 const now=Date.now();
 for(const[id,at]of seenEntries)if(now-at>5*60_000)seenEntries.delete(id);
 if(seenEntries.has(entry.id))return;seenEntries.set(entry.id,now);
 if(seenEntries.size>5_000)seenEntries.delete(seenEntries.keys().next().value as string);
 const actorId=entry.executorId;if(actorId===guild.ownerId||isAllowlisted(guild.id,"trusted_admin",actorId))return;
 const key=guild.id+":"+actorId,events=(windows.get(key)??[]).filter(time=>now-time<windowMs);events.push(now);windows.set(key,events);
 try{recordSecurityEvent({guildId:guild.id,actorId,targetId:targetId??"",eventType:"anti_nuke_"+type,outcome:events.length>=limit?"threshold":"observed",details:"Audit entry "+entry.id+"; recent destructive events="+events.length});}
 catch(error){logger.error({err:error},"Failed to write anti-nuke event");}
 if(events.length<limit)return;
 const bot=await guild.members.fetchMe().catch(()=>null);if(!bot?.permissions.has(PermissionFlagsBits.BanMembers))return;
 const actor=await guild.members.fetch(actorId).catch(()=>null);if(!actor||actor.id===guild.ownerId||actor.roles.highest.position>=bot.roles.highest.position)return;
 try{await guild.members.ban(actorId,{reason:"Anti-nuke: repeated destructive actions detected in a short window."});windows.delete(key);}
 catch(error){logger.warn({err:error,guildId:guild.id,actorId},"Anti-nuke could not ban suspected actor");}
 const log=settings.modLogChannelId?await guild.channels.fetch(settings.modLogChannelId).catch(()=>null):null;
 if(log?.isTextBased()&&"send" in log)await log.send({content:"Anti-nuke detected repeated destructive actions by <@"+actorId+">. Ban request succeeded; inspect audit logs.",allowedMentions:{parse:[]}}).catch(()=>undefined);
 if(windows.size>2_000)for(const[id,times]of windows)if(!times.length||now-times[times.length-1]!>windowMs*2)windows.delete(id);
}
function safeInspect(guild:Guild,type:AuditLogEvent,targetId?:string):void{void inspect(guild,type,targetId).catch(error=>logger.error({err:error,guildId:guild.id},"Anti-nuke event processing failed"));}
export function registerAntiNuke(client:Client):void{
 client.on(Events.ChannelDelete,channel=>{if("guild" in channel)safeInspect(channel.guild,AuditLogEvent.ChannelDelete,channel.id);});
 client.on(Events.ChannelCreate,channel=>{if("guild" in channel)void inspect(channel.guild,AuditLogEvent.ChannelCreate,channel.id);});
 client.on(Events.GuildRoleDelete,role=>safeInspect(role.guild,AuditLogEvent.RoleDelete,role.id));
 client.on(Events.GuildRoleCreate,role=>void inspect(role.guild,AuditLogEvent.RoleCreate,role.id));
 client.on(Events.GuildRoleUpdate,(oldRole,newRole)=>{if(hasNewDangerousPermissions(oldRole,newRole))safeInspect(newRole.guild,AuditLogEvent.RoleUpdate,newRole.id);});
 client.on(Events.GuildMemberUpdate,(oldMember,newMember)=>{
  const gained=newMember.roles.cache.filter(role=>!oldMember.roles.cache.has(role.id)&&HIGH_RISK.some(permission=>role.permissions.has(permission)));
  if(gained.size)safeInspect(newMember.guild,AuditLogEvent.MemberRoleUpdate,newMember.id);
 });
 client.on(Events.GuildMemberRemove,member=>void inspect(member.guild,AuditLogEvent.MemberKick,member.id));
 client.on(Events.GuildMemberAdd,member=>{if(member.user.bot)void inspect(member.guild,AuditLogEvent.BotAdd,member.id);});
 client.on(Events.GuildBanAdd,ban=>safeInspect(ban.guild,AuditLogEvent.MemberBanAdd,ban.user.id));
 client.on(Events.WebhooksUpdate,channel=>{if("guild" in channel){void inspect(channel.guild,AuditLogEvent.WebhookCreate);void inspect(channel.guild,AuditLogEvent.WebhookDelete);}});
}
