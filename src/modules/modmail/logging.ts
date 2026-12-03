import type { Client } from "discord.js";
import { getGuildSettings } from "../../database/repositories/guild-settings";
export async function sendModmailLog(client:Client,guildId:string,content:string):Promise<void>{
 const settings=getGuildSettings(guildId);if(!settings.modmailLogChannelId)return;
 const channel=await client.channels.fetch(settings.modmailLogChannelId).catch(()=>null);
 if(channel?.isTextBased()&&"send" in channel)await channel.send({content,allowedMentions:{parse:[]} }).catch(()=>undefined);
}
