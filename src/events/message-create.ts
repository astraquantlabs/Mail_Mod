import { AttachmentBuilder,Events,type Client,type Message } from "discord.js";
import type { CommandContext } from "../core/command-types";
import type { CommandDispatcher } from "../core/command-dispatcher";
import { parseMention,parsePrefix } from "../core/command-parser";
import { getGuildSettings } from "../database/repositories/guild-settings";
import { isHoneypotChannel } from "../modules/security/honeypot-policy";
import { logger } from "../core/logger";

async function handleCommandMessage(client:Client,dispatcher:CommandDispatcher,message:Message):Promise<void>{
 if(message.author.bot||!message.guild||!client.user)return;
 const settings=getGuildSettings(message.guild.id);
 // A honeypot message must never execute a command before the ban handler processes it.
 if(isHoneypotChannel(message.channelId,settings.honeypotChannelId))return;
 const mention=parseMention(message.content,client.user.id),parsed=mention.kind!=="none"?mention:parsePrefix(message.content,settings.prefix);
 if(parsed.kind==="none")return;
 const member=message.member??await message.guild.members.fetch(message.author.id).catch(()=>null);
 const context:CommandContext={client,guildId:message.guild.id,userId:message.author.id,member,args:parsed.kind==="command"?parsed.args:[],channelId:message.channelId,
  reply:async(content)=>message.reply(content),replyEmbed:async(embed,components)=>message.reply({embeds:[embed],components}),
  replyFile:async(filename,content)=>message.reply({files:[new AttachmentBuilder(Buffer.from(content,"utf8"),{name:filename})]})};
 await dispatcher.dispatch(parsed.kind==="help"?"help":parsed.name,context);
}
export function registerMessageCreate(client:Client,dispatcher:CommandDispatcher):void{
 client.on(Events.MessageCreate,message=>{
  void handleCommandMessage(client,dispatcher,message).catch(async(error:unknown)=>{
   logger.error({err:error,guildId:message.guildId,userId:message.author.id},"Message command handler failed");
   await message.reply("The command failed. The error was logged.").catch(()=>undefined);
  });
 });
}
