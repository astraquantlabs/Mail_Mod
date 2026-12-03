import { SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { hasAccess } from "../core/permission-guard";
import { findTicketByChannel,setTicketClaim,closeTicket,ticketTranscript,storeTicketMessage } from "../modules/modmail/repository";
import { getGuildSettings,setModmailCategory } from "../database/repositories/guild-settings";
import { ChannelType } from "discord.js";
const slash=new SlashCommandBuilder().setName("modmail").setDescription("Configure or manage modmail tickets.")
 .addSubcommand(s=>s.setName("setup").setDescription("Set the private ticket category.").addChannelOption(o=>o.setName("category").setDescription("Private category").addChannelTypes(ChannelType.GuildCategory).setRequired(true)))
 .addSubcommand(s=>s.setName("claim").setDescription("Claim the current ticket."))
 .addSubcommand(s=>s.setName("close").setDescription("Close the current ticket."))
 .addSubcommand(s=>s.setName("reply").setDescription("Reply to the ticket user.").addStringOption(o=>o.setName("message").setDescription("Reply text").setRequired(true)))
 .addSubcommand(s=>s.setName("note").setDescription("Add an internal ticket note.").addStringOption(o=>o.setName("message").setDescription("Internal note").setRequired(true)))
 .addSubcommand(s=>s.setName("transcript").setDescription("Show the ticket transcript."));
export const modmailCommand:BotCommand={name:"modmail",description:"Configure and manage private support tickets.",access:"staff",slash,
 async execute(ctx){
  if(!ctx.guildId||!ctx.member){await ctx.reply("Use this command in a server.");return;}
  const [sub,...args]=ctx.args;
  if(sub==="setup"){
   if(!hasAccess("admin",ctx.member)){await ctx.reply("Only server administrators can configure modmail.");return;}
   const id=args[0]?.match(/\d{17,20}/u)?.[0];if(!id){await ctx.reply("Select a category.");return;}
   const channel=await ctx.client.channels.fetch(id).catch(()=>null);if(!channel||channel.type!==ChannelType.GuildCategory||channel.guildId!==ctx.guildId){await ctx.reply("Invalid category.");return;}
   setModmailCategory(ctx.guildId,id);await ctx.reply("Modmail category configured: "+channel.name);return;
  }
  const channelId=(ctx as typeof ctx & {channelId?:string}).channelId;
  const channel=channelId?await ctx.client.channels.fetch(channelId).catch(()=>null):null;
  const ticket=channel?findTicketByChannel(channel.id):null;
  if(!ticket){await ctx.reply("Use this command inside an open modmail ticket channel.");return;}
  if(sub==="claim"){setTicketClaim(ticket.id,ctx.userId);await ctx.reply("Ticket #"+ticket.id+" claimed.");return;}
  if(sub==="close"){
   const user=await ctx.client.users.fetch(ticket.user_id).catch(()=>null);await user?.send("Your modmail ticket #"+ticket.id+" has been closed.").catch(()=>undefined);
   closeTicket(ticket.id);await ctx.reply("Ticket #"+ticket.id+" closed.");return;
  }
  if(sub==="reply"){const text=args.join(" ");if(!text){await ctx.reply("Provide a reply.");return;}const user=await ctx.client.users.fetch(ticket.user_id).catch(()=>null);if(!user){await ctx.reply("User unavailable.");return;}await user.send("**Staff reply — Ticket #"+ticket.id+"**\n"+text);storeTicketMessage(ticket.id,ctx.userId,"outbound",text);await ctx.reply("Reply sent.");return;}
  if(sub==="note"){const text=args.join(" ");if(!text){await ctx.reply("Provide a note.");return;}storeTicketMessage(ticket.id,ctx.userId,"note",text);await ctx.reply("Internal note saved.");return;}
  if(sub==="transcript"){const rows=ticketTranscript(ticket.id);const output=rows.map(r=>"["+r.created_at+"] "+r.direction+" "+r.author_id+": "+r.content).join("\n");await ctx.reply(output.slice(0,1800)||"No messages stored.");return;}
  await ctx.reply("Use modmail setup, claim, close, reply, note, or transcript.");
 }
};
