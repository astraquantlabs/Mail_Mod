import { PermissionFlagsBits,SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { createCase,listCases } from "../modules/moderation/cases";
function parseTarget(value:string|undefined):string|null{const match=value?.match(/\d{17,20}/u);return match?.[0]??null;}
const slash=new SlashCommandBuilder().setName("mod").setDescription("Moderation actions and case history.")
 .addSubcommand(s=>s.setName("warn").setDescription("Warn a member.").addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("Reason").setRequired(true)))
 .addSubcommand(s=>s.setName("timeout").setDescription("Timeout a member for minutes.").addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true)).addIntegerOption(o=>o.setName("minutes").setDescription("1–40320 minutes").setMinValue(1).setMaxValue(40320).setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("Reason").setRequired(true)))
 .addSubcommand(s=>s.setName("kick").setDescription("Kick a member.").addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("Reason").setRequired(true)))
 .addSubcommand(s=>s.setName("ban").setDescription("Ban a member.").addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("Reason").setRequired(true)))
 .addSubcommand(s=>s.setName("cases").setDescription("Show a member's recent cases.").addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true)));
export const moderationCommand:BotCommand={name:"mod",description:"Warn, timeout, kick, ban, and inspect cases.",aliases:["moderation"],access:"staff",slash,
 async execute(ctx){
  if(!ctx.guildId||!ctx.member){await ctx.reply("Use this command in a server.");return;}
  const[sub,targetValue]=ctx.args,targetId=parseTarget(targetValue);
  if(!sub){await ctx.reply("**Moderation panel**\n!mod warn @member <reason>\n!mod timeout @member <minutes> <reason>\n!mod kick @member <reason>\n!mod ban @member <reason>\n!mod cases @member\nSlash commands: /mod warn, timeout, kick, ban, cases.");return;}
  if(!targetId){await ctx.reply("Mention a valid member. Usage: !mod warn|timeout|kick|ban|cases <member> [reason]");return;}
  const guild=ctx.client.guilds.cache.get(ctx.guildId);if(!guild){await ctx.reply("Server unavailable.");return;}
  if(sub==="cases"){const cases=listCases(ctx.guildId,targetId);await ctx.reply(cases.length?cases.map(c=>"#"+c.id+" "+c.action+" — "+c.reason).join("\n"):"No cases found.");return;}
  const reason=ctx.args.slice(sub==="timeout"?3:2).join(" ")||"No reason provided",target=await guild.members.fetch(targetId).catch(()=>null);
  if(!target){await ctx.reply("Member not found.");return;}
  if(target.id===guild.ownerId||target.roles.highest.position>=ctx.member.roles.highest.position){await ctx.reply("Role hierarchy prevents this action.");return;}
  const me=await guild.members.fetchMe();if(target.roles.highest.position>=me.roles.highest.position){await ctx.reply("My role must be above the target member.");return;}
  try{
   if(sub==="warn"){await target.send("You received a warning in "+guild.name+": "+reason).catch(()=>undefined);}
   else if(sub==="timeout"){const minutes=Number(ctx.args[2]);if(!Number.isInteger(minutes)||minutes<1||minutes>40320){await ctx.reply("Timeout must be 1–40320 minutes.");return;}if(!me.permissions.has(PermissionFlagsBits.ModerateMembers)){await ctx.reply("I need Moderate Members permission.");return;}await target.timeout(minutes*60_000,reason);}
   else if(sub==="kick"){if(!me.permissions.has(PermissionFlagsBits.KickMembers)){await ctx.reply("I need Kick Members permission.");return;}await target.kick(reason);}
   else if(sub==="ban"){if(!me.permissions.has(PermissionFlagsBits.BanMembers)){await ctx.reply("I need Ban Members permission.");return;}await guild.members.ban(targetId,{reason});}
   else{await ctx.reply("Unknown moderation action.");return;}
   const caseId=createCase(guild.id,targetId,ctx.userId,sub,reason);await ctx.reply("Completed "+sub+" for <@"+targetId+">. Case #"+caseId+".");
  }catch{await ctx.reply("Discord rejected the action. Check bot permissions and role hierarchy.");}
 }
};
