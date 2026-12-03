import { Routes,SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { translatableEmbed } from "../utils/translatable-embed";
export const pingCommand:BotCommand={
 name:"ping",description:"Show gateway latency, REST latency, and uptime.",access:"public",cooldownMs:3000,
 slash:new SlashCommandBuilder().setName("ping").setDescription("Show gateway latency, REST latency, and uptime."),
 async execute(context){
  const gateway=context.client.ws.ping;
  let rest="unavailable";
  try{const started=performance.now();await context.client.rest.get(Routes.gateway());rest=Math.round(performance.now()-started)+" ms";}
  catch{/* REST latency is optional; gateway status remains useful. */}
  const uptime=Math.floor((context.client.uptime??0)/1000),description="Gateway: "+(gateway>=0?Math.round(gateway)+" ms":"connecting")
   +"\nREST: "+rest+"\nWebSocket: "+(context.client.isReady()?"ready":"not ready")
   +"\nUptime: "+Math.floor(uptime/3600)+"h "+Math.floor((uptime%3600)/60)+"m "+(uptime%60)+"s";
  const payload=translatableEmbed("Pong!",description);await context.replyEmbed(payload.embed,payload.components);
 }
};
