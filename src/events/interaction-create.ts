import { AttachmentBuilder,Events,type Client } from "discord.js";
import type { CommandContext } from "../core/command-types";
import type { CommandDispatcher } from "../core/command-dispatcher";
export function registerInteractionCreate(client:Client,dispatcher:CommandDispatcher):void{
 client.on(Events.InteractionCreate,async interaction=>{
  if(!interaction.isChatInputCommand())return;
  await interaction.deferReply();
  const member=interaction.guild?await interaction.guild.members.fetch(interaction.user.id).catch(()=>null):null;
  const args=interaction.options.data.flatMap(option=>option.options?[option.name,...option.options.map(child=>String(child.value??""))]:[String(option.value??"")]);
  const context:CommandContext={client,guildId:interaction.guildId,userId:interaction.user.id,member,args,channelId:interaction.channelId??"",
   reply:async(content)=>interaction.editReply(content),replyEmbed:async(embed,components)=>interaction.editReply({embeds:[embed],components}),
   replyFile:async(filename,content)=>interaction.editReply({files:[new AttachmentBuilder(Buffer.from(content,"utf8"),{name:filename})]})};
  try{await dispatcher.dispatch(interaction.commandName,context);}
  catch(error){console.error("Slash command failed",error);await interaction.editReply("The command failed. The error was logged.");}
 });
}
