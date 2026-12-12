import { PermissionFlagsBits,type Message } from "discord.js";
import { getGuildSettings } from "../../database/repositories/guild-settings";
import { isAllowlisted,recordSecurityEvent } from "../../database/repositories/security";
import { hasAccess } from "../../core/permission-guard";
import { createCase,countRecentAutomodStrikes } from "../moderation/cases";
import { calculateAutomodPunishment } from "./punishment";
import { readAutomodPolicy } from "./config";
import { detectMessage } from "./detector";
import { getStringConfigList,isAutomodExempt } from "./exemptions";
import { detectAttachmentRisk } from "./attachments";
import { extractUrls } from "./links";
import { moderateWithOpenAI } from "./ai-moderation";
import { checkUrlReputation } from "./url-reputation";
import { env } from "../../config/runtime";
import { logger } from "../../core/logger";
export async function evaluateAutomod(message:Message):Promise<void>{
 if(!message.guild||message.author.bot||message.webhookId)return;
 const settings=getGuildSettings(message.guild.id);
 if(!settings.automodEnabled||settings.honeypotChannelId===message.channelId||isAllowlisted(message.guild.id,"automod_user",message.author.id))return;
 const member=message.member??await message.guild.members.fetch(message.author.id).catch(()=>null);
 if(!member){logger.warn({guildId:message.guild.id,userId:message.author.id},"Automod skipped because member permissions could not be verified");return;}
 if(hasAccess("staff",member))return;
 const allowedChannels=getStringConfigList(settings.config,"automodAllowedChannels"),allowedRoles=getStringConfigList(settings.config,"automodAllowedRoles");
 if(isAutomodExempt({channelId:message.channelId,roleIds:[...member.roles.cache.keys()],allowedChannels,allowedRoles}))return;
 const blockedTerms=getStringConfigList(settings.config,"blockedTerms");
 const automodPolicy=readAutomodPolicy(settings.config.automodPolicy);
 const findings=detectMessage({content:message.content,userId:message.author.id,guildId:message.guild.id,mentionCount:message.mentions.users.size+message.mentions.roles.size+(message.mentions.everyone?10:0),channelId:message.channelId,config:{blockedTerms}});
 const imageAttachments=[...message.attachments.values()].filter(a=>a.contentType?.startsWith("image/")).slice(0,3);
 for(const attachment of message.attachments.values()){const risk=detectAttachmentRisk(attachment.name);if(risk)findings.push(risk);}
 // Optional providers are opt-in, bounded, and fail-open; a provider outage never punishes a member.
 const urls=extractUrls(message.content);
 if(env.GOOGLE_SAFE_BROWSING_API_KEY&&urls.length){try{findings.push(...await checkUrlReputation({apiKey:env.GOOGLE_SAFE_BROWSING_API_KEY,urls}));}catch(error){logger.warn({err:error,guildId:message.guild.id},"URL reputation unavailable; local checks remain active");}}
 const localScore=findings.length?Math.max(...findings.map(f=>f.score)):0;
 if(env.OPENAI_API_KEY&&(localScore>=25||imageAttachments.length)){try{findings.push(...await moderateWithOpenAI({apiKey:env.OPENAI_API_KEY,text:message.content,images:imageAttachments}));}catch(error){logger.warn({err:error,guildId:message.guild.id},"AI moderation unavailable; local checks remain active");}}
 if(!findings.length)return;
 const score=Math.max(...findings.map(f=>f.score)),shouldDelete=score>=automodPolicy.deleteThreshold;
 let deleted=false;if(shouldDelete){try{await message.delete();deleted=true;}catch(error){logger.warn({err:error,guildId:message.guild.id},"Automod could not delete message");}}
 let punishment="none";
 if(shouldDelete&&deleted){try{
  createCase(message.guild.id,message.author.id,message.client.user?.id??"0","automod_strike",findings.map(f=>f.rule).join(", "));
  const strikes=countRecentAutomodStrikes(message.guild.id,message.author.id),policy=calculateAutomodPunishment(strikes,automodPolicy);
  if(policy.timeoutMs>0){const target=member??await message.guild.members.fetch(message.author.id).catch(()=>null),bot=await message.guild.members.fetchMe();if(target&&target.id!==message.guild.ownerId&&target.roles.highest.position<bot.roles.highest.position&&bot.permissions.has(PermissionFlagsBits.ModerateMembers)){await target.timeout(policy.timeoutMs,"Automod escalation after "+strikes+" strikes in 24 hours.");punishment="timeout "+Math.round(policy.timeoutMs/60_000)+"m";}}
 }catch(error){logger.warn({err:error,guildId:message.guild.id,userId:message.author.id},"Automod escalation failed");}}
 const reason=findings.map(f=>f.rule).join(", ");
 try{recordSecurityEvent({guildId:message.guild.id,actorId:message.author.id,targetId:message.author.id,eventType:"automod",outcome:deleted?"deleted":"flagged",details:reason+"; punishment="+punishment});}catch(error){logger.error({err:error},"Failed to persist automod event");}
 const log=settings.modLogChannelId?await message.guild.channels.fetch(settings.modLogChannelId).catch(()=>null):null;
 if(log?.isTextBased()&&"send" in log)await log.send({content:"Automod "+(deleted?"deleted":"flagged")+" a message by "+message.author.tag+". Rules: "+reason+". Action: "+punishment,allowedMentions:{parse:[]}});
}
