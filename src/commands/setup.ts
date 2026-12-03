import { ChannelType,SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { validateStaffRoleSelection } from "../modules/modmail/access-policy";
import { setPrefix,setStaffRole,setModLogChannel,setModmailLogChannel,setAutomodEnabled,updateGuildConfig,getGuildSettings } from "../database/repositories/guild-settings";
const slash=new SlashCommandBuilder().setName("setup").setDescription("Configure server features (admin only).")
 .addSubcommand(s=>s.setName("prefix").setDescription("Set the prefix.").addStringOption(o=>o.setName("value").setDescription("1–3 characters").setMinLength(1).setMaxLength(3).setRequired(true)))
 .addSubcommand(s=>s.setName("staff-role").setDescription("Set staff role.").addRoleOption(o=>o.setName("role").setDescription("Staff role").setRequired(true)))
 .addSubcommand(s=>s.setName("mod-log").setDescription("Set moderation log channel.").addChannelOption(o=>o.setName("channel").setDescription("Text channel").addChannelTypes(ChannelType.GuildText).setRequired(true)))
 .addSubcommand(s=>s.setName("modmail-log").setDescription("Set the modmail audit channel.").addChannelOption(o=>o.setName("channel").setDescription("Text channel").addChannelTypes(ChannelType.GuildText).setRequired(true)))
 .addSubcommand(s=>s.setName("automod").setDescription("Enable or disable automod.").addBooleanOption(o=>o.setName("enabled").setDescription("Enabled").setRequired(true)))
 .addSubcommand(s=>s.setName("blocked-term").setDescription("Add a blocked term.").addStringOption(o=>o.setName("term").setDescription("Term").setMinLength(3).setMaxLength(64).setRequired(true)))
 .addSubcommand(s=>s.setName("remove-blocked-term").setDescription("Remove a blocked term.").addStringOption(o=>o.setName("term").setDescription("Term").setMinLength(3).setMaxLength(64).setRequired(true)))
 .addSubcommand(s=>s.setName("list-blocked-terms").setDescription("List configured blocked terms."))
 .addSubcommand(s=>s.setName("status").setDescription("Show configuration."));
export const setupCommand:BotCommand={name:"setup",description:"Configure prefix, staff role, automod, blocked terms, and logging.",access:"admin",slash,
 async execute(ctx){
  if(!ctx.guildId){await ctx.reply("Use this in a server.");return;}
  const[sub,...args]=ctx.args;
  if(sub==="prefix"){const value=args.join("");if(!/^[!?.$-]{1,3}$/u.test(value)){await ctx.reply("Prefix must be 1–3 safe punctuation characters.");return;}setPrefix(ctx.guildId,value);await ctx.reply("Prefix set to "+value);return;}
  if(sub==="staff-role"){
   const id=args[0]?.match(/\d{17,20}/u)?.[0];if(!id){await ctx.reply("Select a role.");return;}
   const guild=ctx.client.guilds.cache.get(ctx.guildId);const role=guild?await guild.roles.fetch(id).catch(()=>null):null;
   const issue=validateStaffRoleSelection(role?{id:role.id,managed:role.managed}:null,guild?.roles.everyone.id??"");
   if(issue==="missing"){await ctx.reply("That role does not exist in this server.");return;}
   if(issue==="everyone"){await ctx.reply("The @everyone role cannot be used as the staff role. This would expose private modmail tickets.");return;}
   if(issue==="managed"){await ctx.reply("Managed integration roles cannot be selected as the staff role.");return;}
   setStaffRole(ctx.guildId,id);await ctx.reply("Staff role configured.");return;
  }
  if(sub==="mod-log"){const id=args[0]?.match(/\d{17,20}/u)?.[0];if(!id){await ctx.reply("Select a text channel.");return;}setModLogChannel(ctx.guildId,id);await ctx.reply("Moderation log configured.");return;}
  if(sub==="modmail-log"){const id=args[0]?.match(/\d{17,20}/u)?.[0];if(!id){await ctx.reply("Select a text channel.");return;}setModmailLogChannel(ctx.guildId,id);await ctx.reply("Modmail audit channel configured.");return;}
  if(sub==="automod"){const enabled=args[0]==="true";setAutomodEnabled(ctx.guildId,enabled);await ctx.reply("Automod "+(enabled?"enabled":"disabled")+".");return;}
  if(sub==="blocked-term"||sub==="remove-blocked-term"){
   const term=args.join(" ").trim();if(term.length<3||term.length>64){await ctx.reply("Blocked terms must be 3–64 characters.");return;}
   const current=getGuildSettings(ctx.guildId).config.blockedTerms,old=Array.isArray(current)?current.filter((x):x is string=>typeof x==="string"):[];
   const next=sub==="blocked-term"?[...new Set([...old,term])]:old.filter(x=>x!==term);
   updateGuildConfig(ctx.guildId,{blockedTerms:next});await ctx.reply(sub==="blocked-term"?"Blocked term added. Review false-positive risk before enabling broadly.":"Blocked term removed.");return;
  }
  if(sub==="list-blocked-terms"){const current=getGuildSettings(ctx.guildId).config.blockedTerms,terms=Array.isArray(current)?current.filter((x):x is string=>typeof x==="string"):[];await ctx.reply(terms.length?terms.slice(0,50).map((term,i)=>(i+1)+". "+term).join("\n"):"No custom blocked terms configured.");return;}
  const settings=getGuildSettings(ctx.guildId);await ctx.reply("Prefix: "+settings.prefix+"\nAutomod: "+settings.automodEnabled+"\nStaff role: "+(settings.staffRoleId??"not set")+"\nMod log: "+(settings.modLogChannelId??"not set")+"\nModmail category: "+(settings.modmailCategoryId??"not set")+"\nModmail log: "+(settings.modmailLogChannelId??"not set"));
 }
};
