import { Events, type Client, type Message } from "discord.js";
import type { CommandContext } from "../core/command-types";
import type { CommandDispatcher } from "../core/command-dispatcher";
import { parseMention, parsePrefix } from "../core/command-parser";
import { getGuildSettings } from "../database/repositories/guild-settings";
import { isHoneypotChannel } from "../modules/security/honeypot-policy";
import { logger } from "../core/logger";
import { errorEmbed, infoEmbed, responseEmbed } from "../embeds";
import { getAfkStatus, clearAfkStatus } from "../commands/basic";

async function handleCommandMessage(client: Client, dispatcher: CommandDispatcher, message: Message): Promise<void> {
  if (message.author.bot || !message.guild || !client.user) return;
  const authorAfk = getAfkStatus(message.author.id);
  if (authorAfk && clearAfkStatus(message.author.id)) {
    await message.reply({ embeds: [infoEmbed("AFK cleared", "Welcome back. Your AFK status has been removed.")] }).catch(() => undefined);
  }
  for (const mentioned of message.mentions.users.values()) {
    if (mentioned.id === message.author.id || mentioned.bot) continue;
    const status = getAfkStatus(mentioned.id);
    if (status) {
      await message.reply({ embeds: [infoEmbed(mentioned.username + " is AFK", status.reason)] }).catch(() => undefined);
      break;
    }
  }
  const settings = getGuildSettings(message.guild.id);
  if (isHoneypotChannel(message.channelId, settings.honeypotChannelId)) return;
  const mention = parseMention(message.content, client.user.id);
  const parsed = mention.kind !== "none" ? mention : parsePrefix(message.content, settings.prefix);
  if (parsed.kind === "none") return;
  const member = message.member ?? await message.guild.members.fetch(message.author.id).catch(() => null);
  const context: CommandContext = {
    client, guildId: message.guild.id, userId: message.author.id, member,
    args: parsed.kind === "command" ? parsed.args : [],
    rawArgs: parsed.kind === "command" ? parsed.rawArgs : "",
    channelId: message.channelId,
    reply: async content => message.reply({ embeds: [responseEmbed(content)] }),
    replyEmbed: async (embed, components = []) => message.reply({ embeds: Array.isArray(embed) ? embed : [embed], components }),
    replyFile: async (filename, content) => message.reply({
      embeds: [responseEmbed("File attached: " + filename)],
      files: [{ attachment: Buffer.from(content, "utf8"), name: filename }],
    }),
  };
  await dispatcher.dispatch(parsed.kind === "help" ? "help" : parsed.name, context);
}

export function registerMessageCreate(client: Client, dispatcher: CommandDispatcher): void {
  client.on(Events.MessageCreate, message => {
    void handleCommandMessage(client, dispatcher, message).catch(async (error: unknown) => {
      logger.error({ err: error, guildId: message.guildId, userId: message.author.id }, "Message command handler failed");
      await message.reply({ embeds: [errorEmbed("Command failed", "The error was logged. Please try again later.")] }).catch(() => undefined);
    });
  });
}
