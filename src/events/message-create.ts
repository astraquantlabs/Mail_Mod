import { Events, type Client, type Message } from "discord.js";
import type { CommandDispatcher } from "../core/command-dispatcher";
import { parseMention, parsePrefix } from "../core/command-parser";
import { getGuildSettings } from "../database/repositories/guild-settings";

export function registerMessageCreate(client: Client, dispatcher: CommandDispatcher): void {
  client.on(Events.MessageCreate, async (message: Message) => {
    if (message.author.bot || !message.guild || !client.user) return;
    const mention = parseMention(message.content, client.user.id);
    const parsed = mention.kind !== "none" ? mention : parsePrefix(message.content, getGuildSettings(message.guild.id).prefix);
    if (parsed.kind === "none") return;
    const context = {
      client, guildId: message.guild.id, userId: message.author.id, member: message.member,
      args: parsed.kind === "command" ? parsed.args : [],
      reply: async (content: string) => message.reply(content),
      replyEmbed: async (embed: import("discord.js").EmbedBuilder, components: import("discord.js").ActionRowBuilder<import("discord.js").AnyComponentBuilder>[]) => message.reply({ embeds: [embed], components }),
    };
    try { await dispatcher.dispatch(parsed.kind === "help" ? "help" : parsed.name, context); }
    catch (error) { console.error("Command failed", error); await message.reply("The command failed. The error was logged."); }
  });
}
