import { EmbedBuilder,type Client } from "discord.js";
import { getGuildSettings } from "../../database/repositories/guild-settings";
export type ModerationLogInput={action:string;moderatorId:string;targetId?:string;reason?:string;details?:string;caseId?:number};
export async function logModerationAction(client:Client,guildId:string,input:ModerationLogInput):Promise<void>{
 let channelId:string|null;
 try{channelId=getGuildSettings(guildId).modLogChannelId;}catch{return;}
 if(!channelId)return;
 const channel=await client.channels.fetch(channelId).catch(()=>null);
 if(!channel?.isTextBased()||!("send" in channel))return;
 const embed=new EmbedBuilder().setColor(0x2563EB).setTitle("Moderation: "+input.action)
  .addFields({name:"Moderator",value:"<@"+input.moderatorId+">",inline:true});
 if(input.targetId)embed.addFields({name:"Target",value:"<@"+input.targetId+">",inline:true});
 if(input.caseId!==undefined)embed.addFields({name:"Case",value:"#"+input.caseId,inline:true});
 if(input.reason)embed.addFields({name:"Reason",value:input.reason.slice(0,1024)});
 if(input.details)embed.addFields({name:"Details",value:input.details.slice(0,1024)});
 embed.setTimestamp();
 await channel.send({embeds:[embed],allowedMentions:{parse:[]} }).catch(()=>undefined);
}
