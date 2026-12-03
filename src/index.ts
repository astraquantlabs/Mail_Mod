import { Client,GatewayIntentBits,Partials,Events } from "discord.js";
import { env } from "./config/runtime";
import { logger } from "./core/logger";
import { db } from "./database/connection";
import "./database/migrate";
import { CommandDispatcher } from "./core/command-dispatcher";
import { buildRegistry } from "./core/build-registry";
import { registerMessageCreate } from "./events/message-create";
import { registerInteractionCreate } from "./events/interaction-create";
import { registerTranslationInteractions } from "./modules/translation/interactions";
import { registerHoneypot } from "./modules/security/honeypot";
import { registerAutomod } from "./modules/automod";
import { registerAntiNuke } from "./modules/security/anti-nuke";
import { registerAntiRaid } from "./modules/security/anti-raid";
import { registerModmail } from "./modules/modmail";
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMessages,GatewayIntentBits.MessageContent,GatewayIntentBits.GuildMembers,GatewayIntentBits.GuildModeration,GatewayIntentBits.GuildWebhooks,GatewayIntentBits.DirectMessages],partials:[Partials.Channel],allowedMentions:{parse:[],repliedUser:false}});
const registry=buildRegistry(),dispatcher=new CommandDispatcher(registry);
registerMessageCreate(client,dispatcher);registerInteractionCreate(client,dispatcher);registerTranslationInteractions(client);
registerHoneypot(client);registerAutomod(client);registerAntiNuke(client);registerAntiRaid(client);registerModmail(client);
client.once(Events.ClientReady,ready=>logger.info({user:ready.user.tag,guilds:ready.guilds.cache.size},"Bot ready"));
let stopping=false;
function shutdown(signal:string):void{
 if(stopping)return;
 stopping=true;
 logger.info({signal},"Shutting down");
 client.destroy();
 db.close();
}
process.once("SIGINT",()=>shutdown("SIGINT"));
process.once("SIGTERM",()=>shutdown("SIGTERM"));
process.once("unhandledRejection",(reason:unknown)=>{
 logger.fatal({err:reason},"Unhandled promise rejection; shutting down to avoid running in an unknown state");
 process.exitCode=1;
 shutdown("unhandledRejection");
});
process.once("uncaughtException",(error:Error)=>{
 logger.fatal({err:error},"Uncaught exception; shutting down to avoid running in an unknown state");
 process.exitCode=1;
 shutdown("uncaughtException");
});
client.login(env.DISCORD_TOKEN).catch((error:unknown)=>{
 logger.fatal({err:error},"Discord login failed");
 db.close();
 process.exitCode=1;
});
