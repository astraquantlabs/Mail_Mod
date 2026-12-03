import { ActionRowBuilder,Events,StringSelectMenuBuilder,type Client,type ButtonInteraction,type StringSelectMenuInteraction } from "discord.js";
import { getLanguage,setLanguage } from "../../database/repositories/user-preferences";
import { isLanguageCode,LANGUAGES } from "./languages";
import { getTranslationSource } from "./components";
import { translateText,TranslationError } from "./service";
import { logger } from "../../core/logger";
async function handleTranslation(interaction:ButtonInteraction|StringSelectMenuInteraction):Promise<void>{
 const isLanguageSelect=interaction.isStringSelectMenu()&&interaction.customId.startsWith("tr:language:");
 const isPreferredButton=interaction.isButton()&&interaction.customId.startsWith("tr:preferred:");
 if(!isLanguageSelect&&!isPreferredButton)return;
 const id=interaction.customId.split(":")[2]??"",source=getTranslationSource(id);
 if(!source){await interaction.reply({content:"This translation control has expired. Ask the bot to post it again.",ephemeral:true});return;}
 let language=getLanguage(interaction.user.id);
 if(isPreferredButton&&language==="en"){
  const menu=new StringSelectMenuBuilder().setCustomId("tr:language:"+id).setPlaceholder("Choose your preferred language").addOptions(LANGUAGES.map(item=>({label:item.label,value:item.code})));
  await interaction.reply({content:"Choose a language. Your selection will be remembered for future translations.",components:[new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)],ephemeral:true});
  return;
 }
 await interaction.deferReply({ephemeral:true});
 try{
  if(isLanguageSelect){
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
