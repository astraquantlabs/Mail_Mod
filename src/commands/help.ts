import { SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import type { CommandRegistry } from "../core/command-registry";
import { hasAccess } from "../core/permission-guard";
import { getGuildSettings } from "../database/repositories/guild-settings";
import { translatableEmbed } from "../utils/translatable-embed";
export function createHelpCommand(registry:CommandRegistry):BotCommand{
 return{name:"help",description:"List commands available to you.",aliases:["commands"],access:"public",
  slash:new SlashCommandBuilder().setName("help").setDescription("List commands available to you."),
  async execute(context){
   const visible=registry.all().filter(command=>hasAccess(command.access,context.member));
   const prefix=context.guildId?getGuildSettings(context.guildId).prefix:"!";
   const description=visible.map(command=>command.name+" — "+command.description+" ["+command.access+"]"+(command.aliases?.length?" | aliases: "+command.aliases.join(", "):"")).join("\n")||"No commands available.";
   const payload=translatableEmbed("Programming Bot commands","Prefix: "+prefix+" | Mention: @Bot command | Slash: /command\n\n"+description);
   await context.replyEmbed(payload.embed,payload.components);
  }
 };
}
