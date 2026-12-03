import { Events,type Client,type ButtonInteraction,type StringSelectMenuInteraction } from "discord.js";
import { getLanguage,setLanguage } from "../../database/repositories/user-preferences";
import { isLanguageCode } from "./languages";
import { getTranslationSource } from "./components";
import { translateText,TranslationError } from "./service";
import { logger } from "../../core/logger";
async function handleTranslation(interaction:ButtonInteraction|StringSelectMenuInteraction):Promise<void>{
 const isLanguageSelect=interaction.isStringSelectMenu()&&interaction.customId.startsWith("tr:language:");
 const isPreferredButton=interaction.isButton()&&interaction.customId.startsWith("tr:preferred:");
 if(!isLanguageSelect&&!isPreferredButton)return;
 const id=interaction.customId.split(":")[2]??"",source=getTranslationSource(id);
 if(!source){await interaction.reply({content:"This translation control has expired. Ask the bot to post it again.",ephemeral:true});return;}
 await interaction.deferReply({ephemeral:true});
 try{
  let language=getLanguage(interaction.user.id);
  if(interaction.isStringSelectMenu()&&isLanguageSelect){
   const selected=interaction.values[0]??"";
   if(!isLanguageCode(selected)){await interaction.editReply("That language is not supported.");return;}
   language=selected;setLanguage(interaction.user.id,language);
  }
  const translated=await translateText(interaction.user.id,source,language);
  await interaction.editReply("**"+language.toUpperCase()+"**\n"+translated);
 }catch(error){
  const message=error instanceof TranslationError?error.message:"Translation failed unexpectedly.";
  await interaction.editReply(message);
 }
}
export function registerTranslationInteractions(client:Client):void{
 client.on(Events.InteractionCreate,interaction=>{
  if(!interaction.isButton()&&!interaction.isStringSelectMenu())return;
  void handleTranslation(interaction).catch(error=>logger.error({err:error,userId:interaction.user.id},"Translation interaction failed"));
 });
}
