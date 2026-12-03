import { PermissionFlagsBits,SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { createCase,listCases } from "../modules/moderation/cases";
import { logModerationAction } from "../modules/moderation/logging";
function parseTarget(value:string|undefined):string|null{const match=value?.match(/\d{17,20}/u);return match?.[0]??null;}
const slash=new SlashCommandBuilder().setName("mod").setDescription("Moderation actions and case history.")
 .addSubcommand(s=>s.setName("warn").setDescription("Warn a member.").addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("Reason").setRequired(true)))
 .addSubcommand(s=>s.setName("timeout").setDescription("Timeout a member for minutes.").addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true)).addIntegerOption(o=>o.setName("minutes").setDescription("1–40320 minutes").setMinValue(1).setMaxValue(40320).setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("Reason").setRequired(true)))
 .addSubcommand(s=>s.setName("untimeout").setDescription("Remove a member timeout.").addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("Reason").setRequired(true)))
 .addSubcommand(s=>s.setName("kick").setDescription("Kick a member.").addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("Reason").setRequired(true)))
 .addSubcommand(s=>s.setName("ban").setDescription("Ban a member.").addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("Reason").setRequired(true)))
 .addSubcommand(s=>s.setName("unban").setDescription("Unban a user by ID.").addStringOption(o=>o.setName("user_id").setDescription("Discord user ID").setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("Reason").setRequired(true)))
 .addSubcommand(s=>s.setName("purge").setDescription("Bulk-delete recent messages.").addIntegerOption(o=>o.setName("amount").setDescription("1–100 messages").setMinValue(1).setMaxValue(100).setRequired(true)))
 .addSubcommand(s=>s.setName("slowmode").setDescription("Set channel slowmode.").addIntegerOption(o=>o.setName("seconds").setDescription("0–21600 seconds").setMinValue(0).setMaxValue(21600).setRequired(true)))
 .addSubcommand(s=>s.setName("lock").setDescription("Lock the current channel."))
 .addSubcommand(s=>s.setName("unlock").setDescription("Unlock the current channel."))
 .addSubcommand(s=>s.setName("cases").setDescription("Show a member's recent cases.").addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true)));
export const moderationCommand:BotCommand={name:"mod",description:"Warn, timeout, kick, ban, unban, purge, slowmode, lock, unlock, and inspect cases.",aliases:["moderation"],access:"staff",slash,
 async execute(ctx){
  if(!ctx.guildId||!ctx.member){await ctx.reply("Use this command in a server.");return;}
  const[sub,targetValue]=ctx.args,guild=ctx.client.guilds.cache.get(ctx.guildId);
  if(!guild){await ctx.reply("Server unavailable.");return;}
  if(!sub){await ctx.reply("**Moderation panel**\n!mod warn @member <reason>\n!mod timeout @member <minutes> <reason>\n!mod kick @member <reason>\n!mod ban @member <reason>\n!mod unban <user ID> <reason>\n!mod purge <1–100>\n!mod slowmode <seconds>\n!mod lock / !mod unlock\n!mod cases @member");return;}
  const me=await guild.members.fetchMe();
  if(sub==="purge"){
   const amount=Number(targetValue);if(!Number.isInteger(amount)||amount<1||amount>100){await ctx.reply("Purge amount must be 1–100.");return;}
   if(!ctx.member.permissions.has(PermissionFlagsBits.ManageMessages)||!me.permissions.has(PermissionFlagsBits.ManageMessages)){await ctx.reply("You and the bot both need Manage Messages.");return;}
   const channel=await guild.channels.fetch(ctx.channelId).catch(()=>null);if(!channel?.isTextBased()||!("bulkDelete" in channel)){await ctx.reply("This channel does not support bulk deletion.");return;}
   try{const deleted=await channel.bulkDelete(amount,true);await logModerationAction(ctx.client,guild.id,{action:"purge",moderatorId:ctx.userId,details:"Deleted "+deleted.size+" messages."});await ctx.reply("Deleted "+deleted.size+" recent messages. Messages older than 14 days are skipped by Discord.");}catch{await ctx.reply("Purge failed. Check permissions and channel type.");}return;
  }
  if(sub==="slowmode"){
   const seconds=Number(targetValue);if(!Number.isInteger(seconds)||seconds<0||seconds>21600){await ctx.reply("Slowmode must be 0–21600 seconds.");return;}
   if(!ctx.member.permissions.has(PermissionFlagsBits.ManageChannels)||!me.permissions.has(PermissionFlagsBits.ManageChannels)){await ctx.reply("You and the bot both need Manage Channels.");return;}
   const channel=await guild.channels.fetch(ctx.channelId).catch(()=>null);if(!channel?.isTextBased()||!("setRateLimitPerUser" in channel)){await ctx.reply("This channel does not support slowmode.");return;}
   try{await channel.setRateLimitPerUser(seconds,"Changed by "+ctx.userId);await logModerationAction(ctx.client,guild.id,{action:"slowmode",moderatorId:ctx.userId,details:"Set to "+seconds+" seconds."});await ctx.reply("Slowmode set to "+seconds+" seconds.");}catch{await ctx.reply("Could not change slowmode.");}return;
  }
  if(sub==="lock"||sub==="unlock"){
   if(!ctx.member.permissions.has(PermissionFlagsBits.ManageChannels)||!me.permissions.has(PermissionFlagsBits.ManageChannels)){await ctx.reply("You and the bot both need Manage Channels.");return;}
   const channel=await guild.channels.fetch(ctx.channelId).catch(()=>null);if(!channel?.isTextBased()||!("permissionOverwrites" in channel)){await ctx.reply("This channel cannot be locked.");return;}
   try{await channel.permissionOverwrites.edit(guild.roles.everyone,{SendMessages:sub==="lock"?false:null},{reason:"Channel "+sub+" by "+ctx.userId});await logModerationAction(ctx.client,guild.id,{action:sub,moderatorId:ctx.userId,details:"Channel ID "+ctx.channelId});await ctx.reply("Channel "+(sub==="lock"?"locked":"unlocked")+".");}catch{await ctx.reply("Could not update channel permissions.");}return;
  }
  if(sub==="unban"){
   const userId=parseTarget(targetValue);if(!userId){await ctx.reply("Provide a valid user ID.");return;}
   if(!ctx.member.permissions.has(PermissionFlagsBits.BanMembers)||!me.permissions.has(PermissionFlagsBits.BanMembers)){await ctx.reply("You and the bot both need Ban Members.");return;}
   const reason=(ctx.args.slice(2).join(" ")||"No reason provided").slice(0,500);
   try{await guild.bans.remove(userId,reason);}catch{await ctx.reply("Could not unban that user. Check the ID and permissions.");return;}
   try{const caseId=createCase(guild.id,userId,ctx.userId,"unban",reason);await logModerationAction(ctx.client,guild.id,{action:"unban",moderatorId:ctx.userId,targetId:userId,reason,caseId});await ctx.reply("Unbanned user "+userId+". Case #"+caseId+".");}
   catch{await ctx.reply("The unban succeeded, but its case record could not be saved. Contact an administrator.");}return;
  }
  const targetId=parseTarget(targetValue);
  if(!targetId){await ctx.reply("Mention a valid member. Usage: !mod warn|timeout|kick|ban|cases <member> [reason]");return;}
  if(sub==="cases"){const cases=listCases(ctx.guildId,targetId);await ctx.reply(cases.length?cases.map(c=>"#"+c.id+" "+c.action+" — "+c.reason).join("\n"):"No cases found.");return;}
  const reason=(ctx.args.slice(sub==="timeout"?3:2).join(" ")||"No reason provided").slice(0,500),target=await guild.members.fetch(targetId).catch(()=>null);
  if(!target){await ctx.reply("Member not found.");return;}
  if(target.id===guild.ownerId||target.roles.highest.position>=ctx.member.roles.highest.position){await ctx.reply("Role hierarchy prevents this action.");return;}
  if(target.roles.highest.position>=me.roles.highest.position){await ctx.reply("My role must be above the target member.");return;}
  try{
   if(sub==="warn"){if(!ctx.member.permissions.has(PermissionFlagsBits.ModerateMembers)){await ctx.reply("You need Moderate Members to warn.");return;}await target.send("You received a warning in "+guild.name+": "+reason).catch(()=>undefined);}
   else if(sub==="timeout"){const minutes=Number(ctx.args[2]);if(!Number.isInteger(minutes)||minutes<1||minutes>40320){await ctx.reply("Timeout must be 1–40320 minutes.");return;}if(!ctx.member.permissions.has(PermissionFlagsBits.ModerateMembers)||!me.permissions.has(PermissionFlagsBits.ModerateMembers)){await ctx.reply("You and the bot both need Moderate Members.");return;}await target.timeout(minutes*60_000,reason);}
   else if(sub==="untimeout"){if(!ctx.member.permissions.has(PermissionFlagsBits.ModerateMembers)||!me.permissions.has(PermissionFlagsBits.ModerateMembers)){await ctx.reply("You and the bot both need Moderate Members.");return;}await target.timeout(null,reason);}
   else if(sub==="kick"){if(!ctx.member.permissions.has(PermissionFlagsBits.KickMembers)||!me.permissions.has(PermissionFlagsBits.KickMembers)){await ctx.reply("You and the bot both need Kick Members.");return;}await target.kick(reason);}
   else if(sub==="ban"){if(!ctx.member.permissions.has(PermissionFlagsBits.BanMembers)||!me.permissions.has(PermissionFlagsBits.BanMembers)){await ctx.reply("You and the bot both need Ban Members.");return;}await guild.members.ban(targetId,{reason});}
   else{await ctx.reply("Unknown moderation action.");return;}
  }catch{await ctx.reply("Discord rejected the action. Check bot permissions and role hierarchy.");return;}
  try{const caseId=createCase(guild.id,targetId,ctx.userId,sub,reason);await logModerationAction(ctx.client,guild.id,{action:sub,moderatorId:ctx.userId,targetId,reason,caseId});await ctx.reply("Completed "+sub+" for <@"+targetId+">. Case #"+caseId+".");}
  catch{await ctx.reply("The moderation action succeeded, but its case record could not be saved. Contact an administrator.");}
 }
};
