import { ChannelType, Events, PermissionFlagsBits, type Client, type Message } from "discord.js";
import { getGuildSettings } from "../../database/repositories/guild-settings";
import { hasAccess } from "../../core/permission-guard";
import { logger } from "../../core/logger";
import { createTicket,findOpenTicket,findTicketByChannel,storeTicketMessage } from "./repository";

async function openTicket(client:Client,message:Message):Promise<void>{
 const guilds=client.guilds.cache;
 for(const guild of guilds.values()){
  const settings=getGuildSettings(guild.id);if(!settings.modmailCategoryId)continue;
  const category=await guild.channels.fetch(settings.modmailCategoryId).catch(()=>null);
  if(!category||category.type!==ChannelType.GuildCategory)continue;
  const existing=findOpenTicket(guild.id,message.author.id);
  if(existing?.channel_id){const ch=await guild.channels.fetch(existing.channel_id).catch(()=>null);if(ch?.isTextBased()&&"send" in ch){await ch.send("New message from "+message.author.tag+":\n"+(message.content||"[attachment]"));storeTicketMessage(existing.id,message.author.id,"inbound",message.content);await message.reply("Your message has been added to ticket #"+existing.id+".");return;}}
  const me=await guild.members.fetchMe();
  if(!me.permissions.has(PermissionFlagsBits.ManageChannels)){await message.reply("Modmail is not available right now. Please contact the server staff another way.");return;}
  const channel=await guild.channels.create({name:"modmail-"+message.author.username.toLowerCase().replace(/[^a-z0-9-]/gu,"").slice(0,30)+"-"+Date.now().toString().slice(-5),type:ChannelType.GuildText,parent:category.id,topic:"Modmail user "+message.author.id,permissionOverwrites:[
   {id:guild.roles.everyone.id,deny:[PermissionFlagsBits.ViewChannel]},
   {id:message.author.id,deny:[PermissionFlagsBits.ViewChannel]},
   {id:me.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]},
   ...(settings.staffRoleId?[{id:settings.staffRoleId,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]}]:[])
  ]});
  const ticketId=createTicket(guild.id,message.author.id,channel.id);
  await channel.send("Modmail ticket #"+ticketId+" opened for "+message.author.tag+" ("+message.author.id+").\n"+(message.content||"[attachment]"));
  storeTicketMessage(ticketId,message.author.id,"inbound",message.content);
  await message.reply("Your modmail ticket #"+ticketId+" has been opened. Staff will reply here.");
  return;
 }
 await message.reply("Modmail is not configured in any server. Please contact the server owner.");
}

export function registerModmail(client:Client):void{
 client.on(Events.MessageCreate,async(message:Message)=>{
  if(message.author.bot)return;
  if(!message.guild){
   try{await openTicket(client,message);}catch(error){logger.error({err:error,userId:message.author.id},"Could not open modmail ticket");await message.reply("I could not open your ticket. Please try again later.").catch(()=>undefined);}
   return;
  }
  const ticket=findTicketByChannel(message.channelId);if(!ticket)return;
  const member=message.member;
  if(!member||!hasAccess("staff",member))return;
  const user=await client.users.fetch(ticket.user_id).catch(()=>null);
  if(!user)return;
  const content=message.content||"[attachment]";
  try{
   await user.send("**Staff reply — Ticket #"+ticket.id+"**\n"+content);
   storeTicketMessage(ticket.id,message.author.id,"outbound",content);
   await message.react("📨").catch(()=>undefined);
  }catch{await message.reply("Could not DM the user. They may have DMs disabled.");}
 });
}
