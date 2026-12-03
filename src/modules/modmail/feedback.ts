import {ActionRowBuilder,ButtonBuilder,ButtonStyle,type Client} from "discord.js";
import {getModmailTicketById,saveModmailFeedback} from "./repository";
import {isValidFeedbackRating} from "./feedback-policy";
export async function sendModmailFeedbackPrompt(client:Client,ticketId:number,userId:string,notice:string):Promise<void>{
 const user=await client.users.fetch(userId).catch(()=>null);if(!user)return;
 const row=new ActionRowBuilder<ButtonBuilder>().addComponents(
  ...[1,2,3,4,5].map(rating=>new ButtonBuilder().setCustomId("modmail:feedback:"+ticketId+":"+rating).setLabel(String(rating)).setStyle(ButtonStyle.Secondary))
 );
 await user.send({content:notice+"\nPlease rate your support experience from 1 (poor) to 5 (excellent).",components:[row]}).catch(()=>undefined);
}
export async function handleModmailFeedback(interaction:{isButton:()=>boolean;customId:string;user:{id:string};reply:(options:{content:string;ephemeral:true})=>Promise<unknown>}):Promise<void>{
 if(!interaction.isButton()||!interaction.customId.startsWith("modmail:feedback:"))return;
 const parts=interaction.customId.split(":"),ticketId=Number(parts[2]),rating=Number(parts[3]);
 if(!Number.isSafeInteger(ticketId)||!isValidFeedbackRating(rating)){await interaction.reply({content:"Invalid feedback control.",ephemeral:true});return;}
 const ticket=getModmailTicketById(ticketId);
 if(!ticket||ticket.user_id!==interaction.user.id){await interaction.reply({content:"This feedback form does not belong to your account.",ephemeral:true});return;}
 try{saveModmailFeedback(ticketId,ticket.guild_id,interaction.user.id,rating);}
 catch{await interaction.reply({content:"Feedback could not be saved right now. Please try again later.",ephemeral:true});return;}
 await interaction.reply({content:"Thank you. Your feedback has been recorded.",ephemeral:true});
}
