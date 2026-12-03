import { randomUUID } from "node:crypto";
import { ActionRowBuilder,ButtonBuilder,ButtonStyle,type MessageCreateOptions } from "discord.js";
const SOURCE_LIMIT=1_000,SOURCE_TTL=10*60*1000;
type StoredText={text:string;expiresAt:number};
const sources=new Map<string,StoredText>();
function pruneSources(now=Date.now()):void{
 for(const[id,entry]of sources)if(entry.expiresAt<=now)sources.delete(id);
 while(sources.size>=SOURCE_LIMIT){const oldest=sources.keys().next().value as string|undefined;if(!oldest)break;sources.delete(oldest);}
}
export function getTranslationSource(id:string):string|undefined{
 const entry=sources.get(id);if(!entry||entry.expiresAt<=Date.now()){sources.delete(id);return undefined;}return entry.text;
}
export function buildTranslationComponents(text:string):NonNullable<MessageCreateOptions["components"]>{
 const id=randomUUID().replaceAll("-","").slice(0,16);pruneSources();sources.set(id,{text:text.slice(0,800),expiresAt:Date.now()+SOURCE_TTL});
 const button=new ButtonBuilder().setCustomId("tr:preferred:"+id).setLabel("Translate").setStyle(ButtonStyle.Primary);
 return [new ActionRowBuilder<ButtonBuilder>().addComponents(button).toJSON()];
}
