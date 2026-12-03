import { PermissionFlagsBits,type Message } from "discord.js";
import { getGuildSettings } from "../../database/repositories/guild-settings";
import { isAllowlisted,recordSecurityEvent } from "../../database/repositories/security";
import { hasAccess } from "../../core/permission-guard";
import { createCase,countRecentAutomodStrikes } from "../moderation/cases";
import { calculateAutomodPunishment } from "./punishment";
import { detectMessage } from "./detector";
import { getStringConfigList,isAutomodExempt } from "./exemptions";
import { logger } from "../../core/logger";
const DANGEROUS_EXTENSIONS=new Set([".exe",".dll",".scr",".bat",".cmd",".com",".msi",".ps1",".vbs",".js",".jar",".apk",".sh"]);
export async function evaluateAutomod(message:Message):Promise<void>{
 if(!message.guild||message.author.bot||message.webhookId)return;
 const settings=getGuildSettings(message.guild.id);
 if(!settings.automodEnabled||settings.honeypotChannelId===message.channelId||isAllowlisted(message.guild.id,"automod_user",message.author.id))return;
 const member=message.member??await message.guild.members.fetch(message.author.id).catch(()=>null);
 if(!member){logger.warn({guildId:message.guild.id,userId:message.author.id},"Automod skipped because member permissions could not be verified");return;}
 if(hasAccess("staff",member))return;
 const allowedChannels=getStringConfigList(settings.config,"automodAllowedChannels");
 const allowedRoles=getStringConfigList(settings.config,"automodAllowedRoles");
 if(isAutomodExempt({channelId:message.channelId,roleIds:[...member.roles.cache.keys()],allowedChannels,allowedRoles}))return;
 const blockedTerms=getStringConfigList(settings.config,"blockedTerms");
 const findings=detectMessage({content:message.content,userId:message.author.id,guildId:message.guild.id,mentionCount:message.mentions.users.size+message.mentions.roles.size+(message.mentions.everyone?10:0),channelId:message.channelId,config:{blockedTerms}});
 const dangerous=message.attachments.some(file=>DANGEROUS_EXTENSIONS.has(file.name.slice(file.name.lastIndexOf(".")).toLowerCase()));
 if(dangerous)findings.push({rule:"dangerous_attachment",score:95,reason:"Potentially executable attachment."});
 if(!findings.length)return;
 const score=Math.max(...findings.map(f=>f.score)),shouldDelete=score>=50;
 let deleted=false;if(shouldDelete){try{await message.delete();deleted=true;}catch(error){logger.warn({err:error,guildId:message.guild.id},"Automod could not delete message");}}
 let punishment="none";
 if(shouldDelete&&deleted){
  try{
   createCase(message.guild.id,message.author.id,message.client.user?.id??"0","automod_strike",findings.map(f=>f.rule).join(", "));
   const strikes=countRecentAutomodStrikes(message.guild.id,message.author.id),policy=calculateAutomodPunishment(strikes);
   if(policy.timeoutMs>0){
    const target=member??await message.guild.members.fetch(message.author.id).catch(()=>null),bot=await message.guild.members.fetchMe();
    if(target&&target.id!==message.guild.ownerId&&target.roles.highest.position<bot.roles.highest.position&&bot.permissions.has(PermissionFlagsBits.ModerateMembers)){
     await target.timeout(policy.timeoutMs,"Automod escalation after "+strikes+" strikes in 24 hours.");punishment="timeout "+Math.round(policy.timeoutMs/60_000)+"m";
    }
   }
  }catch(error){logger.warn({err:error,guildId:message.guild.id,userId:message.author.id},"Automod escalation failed");}
 }
 const reason=findings.map(f=>f.rule).join(", ");
 try{recordSecurityEvent({guildId:message.guild.id,actorId:message.author.id,targetId:message.author.id,eventType:"automod",outcome:deleted?"deleted":"flagged",details:reason+"; punishment="+punishment});}
 catch(error){logger.error({err:error},"Failed to persist automod event");}
 const log=settings.modLogChannelId?await message.guild.channels.fetch(settings.modLogChannelId).catch(()=>null):null;
 if(log?.isTextBased()&&"send" in log)await log.send({content:"Automod "+(deleted?"deleted":"flagged")+" a message by "+message.author.tag+". Rules: "+reason+". Action: "+punishment,allowedMentions:{parse:[]}});
}
