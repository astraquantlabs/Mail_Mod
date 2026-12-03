import { ChannelType,SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { validateStaffRoleSelection } from "../modules/modmail/access-policy";
import { setPrefix,setStaffRole,setModLogChannel,setModmailLogChannel,setAutomodEnabled,updateGuildConfig,getGuildSettings } from "../database/repositories/guild-settings";
import { getStringConfigList } from "../modules/automod/exemptions";
import { normalizeForModeration } from "../modules/automod/normalize";
function extractId(value:string|undefined):string|null{return value?.match(/\d{17,20}/u)?.[0]??null;}
function updateConfigList(guildId:string,key:string,value:string,add:boolean):void{
 const current=getStringConfigList(getGuildSettings(guildId).config,key);
 const next=add?[...new Set([...current,value])]:current.filter(item=>item!==value);
 updateGuildConfig(guildId,{[key]:next});
}
const slash=new SlashCommandBuilder().setName("setup").setDescription("Configure server features (admin only).")
 .addSubcommand(s=>s.setName("prefix").setDescription("Set the prefix.").addStringOption(o=>o.setName("value").setDescription("1–3 characters").setMinLength(1).setMaxLength(3).setRequired(true)))
 .addSubcommand(s=>s.setName("staff-role").setDescription("Set staff role.").addRoleOption(o=>o.setName("role").setDescription("Staff role").setRequired(true)))
 .addSubcommand(s=>s.setName("mod-log").setDescription("Set moderation log channel.").addChannelOption(o=>o.setName("channel").setDescription("Text channel").addChannelTypes(ChannelType.GuildText).setRequired(true)))
 .addSubcommand(s=>s.setName("modmail-log").setDescription("Set the modmail audit channel.").addChannelOption(o=>o.setName("channel").setDescription("Text channel").addChannelTypes(ChannelType.GuildText).setRequired(true)))
 .addSubcommand(s=>s.setName("automod").setDescription("Enable or disable automod.").addBooleanOption(o=>o.setName("enabled").setDescription("Enabled").setRequired(true)))
 .addSubcommand(s=>s.setName("blocked-term").setDescription("Add a blocked term.").addStringOption(o=>o.setName("term").setDescription("Term").setMinLength(3).setMaxLength(64).setRequired(true)))
 .addSubcommand(s=>s.setName("remove-blocked-term").setDescription("Remove a blocked term.").addStringOption(o=>o.setName("term").setDescription("Term").setMinLength(3).setMaxLength(64).setRequired(true)))
 .addSubcommand(s=>s.setName("list-blocked-terms").setDescription("List configured blocked terms."))
 .addSubcommand(s=>s.setName("automod-allow-channel").setDescription("Exempt a channel from automod.").addChannelOption(o=>o.setName("channel").setDescription("Exempt channel").addChannelTypes(ChannelType.GuildText).setRequired(true)))
 .addSubcommand(s=>s.setName("automod-remove-channel").setDescription("Remove a channel automod exemption.").addChannelOption(o=>o.setName("channel").setDescription("Channel").addChannelTypes(ChannelType.GuildText).setRequired(true)))
 .addSubcommand(s=>s.setName("automod-allow-role").setDescription("Exempt a role from automod.").addRoleOption(o=>o.setName("role").setDescription("Exempt role").setRequired(true)))
 .addSubcommand(s=>s.setName("automod-remove-role").setDescription("Remove a role automod exemption.").addRoleOption(o=>o.setName("role").setDescription("Role").setRequired(true)))
 .addSubcommand(s=>s.setName("status").setDescription("Show configuration."));
export const setupCommand:BotCommand={name:"setup",description:"Configure prefix, staff role, automod, exemptions, blocked terms, and logging.",access:"admin",slash,
 async execute(ctx){
  if(!ctx.guildId){await ctx.reply("Use this in a server.");return;}
  const[sub,...args]=ctx.args;
  const guild=ctx.client.guilds.cache.get(ctx.guildId);
  if(sub==="automod-allow-channel"||sub==="automod-remove-channel"){
   const id=extractId(args[0]);if(!id){await ctx.reply("Choose a text channel in this server.");return;}
   if(sub==="automod-allow-channel"){
    const channel=guild?await guild.channels.fetch(id).catch(()=>null):null;
    if(!channel||channel.type!==ChannelType.GuildText){await ctx.reply("Choose a text channel in this server.");return;}
    updateConfigList(ctx.guildId,"automodAllowedChannels",id,true);await ctx.reply("Automod exemption added for "+channel.toString()+".");return;
   }
   updateConfigList(ctx.guildId,"automodAllowedChannels",id,false);await ctx.reply("Automod channel exemption removed for <#"+id+">.");return;
  }
  if(sub==="automod-allow-role"||sub==="automod-remove-role"){
   const id=extractId(args[0]);if(!id){await ctx.reply("Choose a valid role in this server.");return;}
   if(sub==="automod-allow-role"){
    const role=guild?await guild.roles.fetch(id).catch(()=>null):null;
    if(!role||role.id===guild?.roles.everyone.id){await ctx.reply("Choose a valid non-everyone role in this server.");return;}
    updateConfigList(ctx.guildId,"automodAllowedRoles",id,true);await ctx.reply("Automod exemption added for @"+role.name+".");return;
   }
   updateConfigList(ctx.guildId,"automodAllowedRoles",id,false);await ctx.reply("Automod role exemption removed for <@&"+id+">.");return;
  }
  if(sub==="prefix"){const value=args.join("");if(!/^[!?.$-]{1,3}$/u.test(value)){await ctx.reply("Prefix must be 1–3 safe punctuation characters.");return;}setPrefix(ctx.guildId,value);await ctx.reply("Prefix set to "+value);return;}
  if(sub==="staff-role"){
   const id=extractId(args[0]);if(!id){await ctx.reply("Select a role.");return;}
   const role=guild?await guild.roles.fetch(id).catch(()=>null):null;
   const issue=validateStaffRoleSelection(role?{id:role.id,managed:role.managed}:null,guild?.roles.everyone.id??"");
   if(issue==="missing"){await ctx.reply("That role does not exist in this server.");return;}
   if(issue==="everyone"){await ctx.reply("The @everyone role cannot be used as the staff role. This would expose private modmail tickets.");return;}
   if(issue==="managed"){await ctx.reply("Managed integration roles cannot be selected as the staff role.");return;}
   setStaffRole(ctx.guildId,id);await ctx.reply("Staff role configured.");return;
  }
  if(sub==="mod-log"||sub==="modmail-log"){const id=extractId(args[0]);if(!id){await ctx.reply("Select a text channel.");return;}if(sub==="mod-log")setModLogChannel(ctx.guildId,id);else setModmailLogChannel(ctx.guildId,id);await ctx.reply(sub==="mod-log"?"Moderation log configured.":"Modmail audit channel configured.");return;}
  if(sub==="automod"){
   if(args[0]!=="true"&&args[0]!=="false"){await ctx.reply("Usage: !setup automod true|false");return;}
   const enabled=args[0]==="true";setAutomodEnabled(ctx.guildId,enabled);await ctx.reply("Automod "+(enabled?"enabled":"disabled")+".");return;
  }
  if(sub==="blocked-term"||sub==="remove-blocked-term"){
   const term=args.join(" ").trim();if(term.length<3||term.length>64){await ctx.reply("Blocked terms must be 3–64 characters.");return;}
   const current=getStringConfigList(getGuildSettings(ctx.guildId).config,"blockedTerms"),normalized=normalizeForModeration(term);
   const next=sub==="blocked-term"
    ?(current.some(item=>normalizeForModeration(item)===normalized)?current:[...current,term])
    :current.filter(item=>normalizeForModeration(item)!==normalized);
   updateGuildConfig(ctx.guildId,{blockedTerms:next});await ctx.reply(sub==="blocked-term"?"Blocked term added. Review false-positive risk before enabling broadly.":"Blocked term removed.");return;
  }
  if(sub==="list-blocked-terms"){const terms=getStringConfigList(getGuildSettings(ctx.guildId).config,"blockedTerms");await ctx.reply(terms.length?terms.slice(0,50).map((term,i)=>(i+1)+". "+term).join("\n"):"No custom blocked terms configured.");return;}
  const settings=getGuildSettings(ctx.guildId);
  await ctx.reply("Prefix: "+settings.prefix+"\nAutomod: "+settings.automodEnabled+"\nStaff role: "+(settings.staffRoleId??"not set")+"\nMod log: "+(settings.modLogChannelId??"not set")+"\nModmail category: "+(settings.modmailCategoryId??"not set")+"\nModmail log: "+(settings.modmailLogChannelId??"not set")+"\nAutomod channel exemptions: "+getStringConfigList(settings.config,"automodAllowedChannels").length+"\nAutomod role exemptions: "+getStringConfigList(settings.config,"automodAllowedRoles").length);
 }
};
