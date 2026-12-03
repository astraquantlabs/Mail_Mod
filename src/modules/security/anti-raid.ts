import { Events,PermissionFlagsBits,type Client,type GuildMember } from "discord.js";
import { getGuildSettings } from "../../database/repositories/guild-settings";
import { recordSecurityEvent } from "../../database/repositories/security";
import { recordJoin } from "./raid-detector";
import { logger } from "../../core/logger";
async function handleMemberAdd(member:GuildMember):Promise<void>{
 if(member.user.bot)return;
 const settings=getGuildSettings(member.guild.id);if(settings.securityMode==="off")return;
 const threshold=settings.securityMode==="strict"?5:8,result=recordJoin(member.guild.id,Date.now(),threshold);
 if(result.triggered){
  try{recordSecurityEvent({guildId:member.guild.id,actorId:member.user.id,targetId:member.user.id,eventType:"anti_raid",outcome:"raid_mode_enabled",details:"Join burst "+result.count+" in 10 seconds; raid mode active for 5 minutes."});}
  catch(error){logger.error({err:error},"Failed to persist raid event");}
  const log=settings.modLogChannelId?await member.guild.channels.fetch(settings.modLogChannelId).catch(()=>null):null;
  if(log?.isTextBased()&&"send" in log){const staffMention=settings.staffRoleId?"<@&"+settings.staffRoleId+"> ":"";await log.send({content:staffMention+"Possible raid detected: "+result.count+" members joined within 10 seconds. Monitoring is active for 5 minutes.",allowedMentions:{parse:[],roles:settings.staffRoleId?[settings.staffRoleId]:[]}}).catch(()=>undefined);}
 }
 if(result.active&&settings.securityMode==="strict"&&Date.now()-member.user.createdTimestamp<7*24*60*60_000){
  try{const bot=await member.guild.members.fetchMe();if(bot.permissions.has(PermissionFlagsBits.ModerateMembers)&&member.roles.highest.position<bot.roles.highest.position){await member.timeout(10*60_000,"Strict anti-raid: new account joined during a detected join burst.");}}
  catch(error){logger.warn({err:error,guildId:member.guild.id,userId:member.id},"Strict anti-raid could not apply verification timeout");}
 }
}
export function registerAntiRaid(client:Client):void{
 client.on(Events.GuildMemberAdd,member=>{void handleMemberAdd(member).catch(error=>logger.error({err:error,guildId:member.guild.id,userId:member.id},"Anti-raid event processing failed"));});
}
