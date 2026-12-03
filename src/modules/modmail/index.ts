import { ActionRowBuilder,ChannelType,Events,PermissionFlagsBits,StringSelectMenuBuilder,type Client,type Message,type StringSelectMenuInteraction } from "discord.js";
import { getGuildSettings } from "../../database/repositories/guild-settings";
import { hasAccess } from "../../core/permission-guard";
import { logger } from "../../core/logger";
import { createTicket,findOpenTicket,findTicketByChannel,storeTicketMessage,isModmailBlocked } from "./repository";
import { sendModmailLog } from "./logging";
type Pending={userId:string;content:string;attachments:string[];expiresAt:number};
const pending=new Map<string,Pending>();
function attachmentLinks(message:Message):string[]{return[...message.attachments.values()].slice(0,5).map(file=>file.url);}
function prunePending():void{const now=Date.now();for(const[id,value]of pending)if(value.expiresAt<=now)pending.delete(id);while(pending.size>500)pending.delete(pending.keys().next().value as string);}
async function openTicketForGuild(client:Client,message:Message,guildId:string,content:string,attachments:string[]):Promise<void>{
 const guild=await client.guilds.fetch(guildId).catch(()=>null);if(!guild){await message.reply("That server is no longer available.");return;}
 if(isModmailBlocked(guild.id,message.author.id)){await message.reply("You cannot open a modmail ticket in this server.");return;}
 const settings=getGuildSettings(guild.id);if(!settings.modmailCategoryId){await message.reply("Modmail is not configured for that server.");return;}
 const category=await guild.channels.fetch(settings.modmailCategoryId).catch(()=>null);if(!category||category.type!==ChannelType.GuildCategory){await message.reply("The configured modmail category is unavailable. Contact server staff.");return;}
 const existing=findOpenTicket(guild.id,message.author.id);
 if(existing?.channel_id){
  const channel=await guild.channels.fetch(existing.channel_id).catch(()=>null);
  if(channel?.isTextBased()&&"send" in channel){
   await channel.send({content:"New message from "+message.author.tag+":\n"+(content||"[attachment]")+"\n"+attachments.join("\n"),allowedMentions:{parse:[]}});
   storeTicketMessage(existing.id,message.author.id,"inbound",[content,...attachments].join("\n"));
   await message.reply("Your message has been added to ticket #"+existing.id+".");return;
  }
 }
 const me=await guild.members.fetchMe();if(!me.permissions.has(PermissionFlagsBits.ManageChannels)){await message.reply("Modmail is temporarily unavailable. Please contact server staff.");return;}
 const channel=await guild.channels.create({
  name:"modmail-"+message.author.username.toLowerCase().replace(/[^a-z0-9-]/gu,"").slice(0,25)+"-"+Date.now().toString().slice(-5),
  type:ChannelType.GuildText,parent:category.id,topic:"Modmail user "+message.author.id,
  permissionOverwrites:[
   {id:guild.roles.everyone.id,deny:[PermissionFlagsBits.ViewChannel]},
   {id:message.author.id,deny:[PermissionFlagsBits.ViewChannel]},
   {id:me.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]},
   ...(settings.staffRoleId?[{id:settings.staffRoleId,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]}]:[])
  ]
 });
 const ticketId=createTicket(guild.id,message.author.id,channel.id);
 await channel.send({content:"Modmail ticket #"+ticketId+" opened for "+message.author.tag+" ("+message.author.id+").\n"+(content||"[attachment]")+"\n"+attachments.join("\n"),allowedMentions:{parse:[]}});
 storeTicketMessage(ticketId,message.author.id,"inbound",[content,...attachments].join("\n"));
 await sendModmailLog(client,guild.id,"Modmail ticket #"+ticketId+" opened for user "+message.author.id+" in <#"+channel.id+">.");
 await message.reply("Your modmail ticket #"+ticketId+" has been opened. Staff will reply here.");
}
async function handleMessage(client:Client,message:Message):Promise<void>{
 if(message.author.bot)return;
 if(!message.guild){
  const available=client.guilds.cache.filter(guild=>Boolean(getGuildSettings(guild.id).modmailCategoryId)&&!isModmailBlocked(guild.id,message.author.id));
  if(available.size===0){await message.reply("Modmail is not configured or available to you in any server.");return;}
  const content=message.content,attachments=attachmentLinks(message);
  if(available.size===1){await openTicketForGuild(client,message,available.first()!.id,content,attachments);return;}
  prunePending();const token=crypto.randomUUID().replaceAll("-","").slice(0,16);
  pending.set(token,{userId:message.author.id,content,attachments,expiresAt:Date.now()+10*60_000});
  const menu=new StringSelectMenuBuilder().setCustomId("modmail:server:"+token).setPlaceholder("Choose the server to contact")
   .addOptions(available.map(guild=>({label:guild.name.slice(0,100),value:guild.id,description:"Open a private support ticket"})).slice(0,25));
  await message.reply({content:"Which server do you want to contact?",components:[new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)]});
  return;
 }
 const ticket=findTicketByChannel(message.channelId);if(!ticket||ticket.status!=="open")return;
 const member=message.member;if(!member||!hasAccess("staff",member))return;
 const user=await client.users.fetch(ticket.user_id).catch(()=>null);if(!user)return;
 const content=message.content||"[attachment]",attachments=attachmentLinks(message);
 try{
  await user.send({content:"**Staff reply — Ticket #"+ticket.id+"**\n"+content+"\n"+attachments.join("\n"),allowedMentions:{parse:[]}});
  storeTicketMessage(ticket.id,message.author.id,"outbound",[content,...attachments].join("\n"));
  await message.react("📨").catch(()=>undefined);
 }catch{await message.reply("Could not DM the user. They may have DMs disabled.");}
}
async function handleSelector(client:Client,interaction:StringSelectMenuInteraction):Promise<void>{
 if(!interaction.customId.startsWith("modmail:server:"))return;
 const token=interaction.customId.split(":")[2]??"",request=pending.get(token);
 if(!request||request.expiresAt<=Date.now()||request.userId!==interaction.user.id){pending.delete(token);await interaction.reply({content:"This server selector expired or belongs to another user.",ephemeral:true});return;}
 pending.delete(token);await interaction.deferUpdate();
 const guildId=interaction.values[0];if(!guildId){await interaction.followUp({content:"Choose a server first.",ephemeral:true});return;}
 const dm=interaction.channel;if(!dm?.isDMBased()){await interaction.followUp({content:"Please continue in DMs with the bot.",ephemeral:true});return;}
 const userMessage=await dm.messages.fetch(interaction.message.id).catch(()=>null);
 if(!userMessage){await interaction.followUp({content:"Could not retrieve your request. Send your message again.",ephemeral:true});return;}
 await openTicketForGuild(client,userMessage,guildId,request.content,request.attachments);
 await interaction.message.edit({components:[]}).catch(()=>undefined);
}
export function registerModmail(client:Client):void{
 client.on(Events.MessageCreate,message=>{void handleMessage(client,message).catch(error=>logger.error({err:error,userId:message.author.id},"Modmail message handler failed"));});
 client.on(Events.InteractionCreate,interaction=>{
  if(!interaction.isStringSelectMenu())return;
  void handleSelector(client,interaction).catch(error=>logger.error({err:error,userId:interaction.user.id},"Modmail selector handler failed"));
 });
}
