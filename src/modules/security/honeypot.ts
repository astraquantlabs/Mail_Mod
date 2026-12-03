import { Events, EmbedBuilder, type Client, type Message } from "discord.js";
import { getGuildSettings } from "../../database/repositories/guild-settings";
import { isAllowlisted, recordSecurityEvent } from "../../database/repositories/security";
import { translatableEmbed } from "../../utils/translatable-embed";
import { logger } from "../../core/logger";

async function notifyStaff(client: Client, message: Message, outcome: string, deleted: boolean, details: string): Promise<void> {
  const guild = message.guild;
  const settings = getGuildSettings(guild.id);
  const content = [
    "# Don't Message 🔴",
    "It is for automation bots,",
    "Account: " + message.author.tag + " (" + message.author.id + ")",
    "Message: " + (message.content.slice(0, 700) || "[no text]"),
    "Delete: " + (deleted ? "success" : "failed"),
    "Ban: " + outcome,
    details ? "Details: " + details.slice(0, 250) : "",
  ].filter(Boolean).join("\n");
  const payload = translatableEmbed("HONEY 🍯POT", content);
  const channel = settings.modLogChannelId ? await guild.channels.fetch(settings.modLogChannelId).catch(() => null) : null;
  if (channel?.isTextBased() && "send" in channel) {
    await channel.send({ embeds: [payload.embed], components: payload.components, allowedMentions: { parse: [] } }).catch((error: unknown) => {
      logger.warn({ err: error, guildId: guild.id }, "Could not send honeypot log to mod log channel");
    });
    return;
  }
  const owner = await client.users.fetch(guild.ownerId).catch(() => null);
  if (owner) {
    await owner.send({ embeds: [payload.embed], components: payload.components, allowedMentions: { parse: [] } }).catch((error: unknown) => {
      logger.warn({ err: error, guildId: guild.id }, "Could not DM guild owner about honeypot event");
    });
  }
}

export function registerHoneypot(client: Client): void {
  client.on(Events.MessageCreate, async (message: Message) => {
    if (!message.guild || !client.user || message.author.id === client.user.id) return;
    const settings = getGuildSettings(message.guild.id);
    if (!settings.honeypotChannelId || message.channelId !== settings.honeypotChannelId) return;
    if (message.author.bot && isAllowlisted(message.guild.id, "honeypot_bot", message.author.id)) return;

    let deleted = false;
    try { await message.delete(); deleted = true; }
    catch (error) { logger.warn({ err: error, guildId: message.guild.id, messageId: message.id }, "Honeypot message deletion failed"); }

    let outcome = "ban_failed";
    let details = "";
    if (message.author.id === message.guild.ownerId) {
      outcome = "blocked_guild_owner";
      details = "Discord does not allow the bot to ban the server owner.";
    } else {
      try {
        await message.guild.members.ban(message.author.id, { reason: "HONEY 🍯POT: message posted in protected channel." });
        outcome = "banned";
      } catch (error) {
        details = error instanceof Error ? error.message : "Discord API rejected the ban request.";
        outcome = "ban_failed";
      }
    }

    try {
      recordSecurityEvent({
        guildId: message.guild.id,
        actorId: message.author.id,
        targetId: message.author.id,
        eventType: "honeypot_message",
        outcome,
        details: "deleted=" + deleted + "; " + details,
      });
    } catch (error) {
      logger.error({ err: error, guildId: message.guild.id }, "Could not persist honeypot security event");
    }

    await notifyStaff(client, message, outcome, deleted, details);
  });
}
