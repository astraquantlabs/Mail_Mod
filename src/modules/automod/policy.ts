import type { GuildMember, Message } from "discord.js";
import { PermissionFlagsBits } from "discord.js";
import { getGuildSettings } from "../../database/repositories/guild-settings";
import { isAllowlisted, recordSecurityEvent } from "../../database/repositories/security";
import { detectMessage } from "./detector";
import { logger } from "../../core/logger";

export async function evaluateAutomod(message: Message): Promise<void> {
  if (!message.guild || message.author.bot || message.webhookId) return;
  const settings = getGuildSettings(message.guild.id);
  if (!settings.automodEnabled || isAllowlisted(message.guild.id, "automod_user", message.author.id)) return;
  const member = message.member as GuildMember | null;
  if (member?.permissions.has(PermissionFlagsBits.Administrator)) return;
  const blockedTerms = Array.isArray(settings.config.blockedTerms) ? settings.config.blockedTerms.filter((x): x is string => typeof x === "string") : [];
  const findings = detectMessage({
    content: message.content, userId: message.author.id, guildId: message.guild.id,
    mentionCount: message.mentions.users.size + message.mentions.roles.size + (message.mentions.everyone ? 10 : 0),
    config: { blockedTerms },
  });
  if (!findings.length) return;
  const score = Math.max(...findings.map((finding) => finding.score));
  const shouldDelete = score >= 50;
  let deleted = false;
  if (shouldDelete) {
    try { await message.delete(); deleted = true; }
    catch (error) { logger.warn({ err: error, guildId: message.guild.id }, "Automod could not delete message"); }
  }
  const reason = findings.map((finding) => finding.rule).join(", ");
  try {
    recordSecurityEvent({ guildId: message.guild.id, actorId: message.author.id, targetId: message.author.id,
      eventType: "automod", outcome: deleted ? "deleted" : "flagged", details: reason });
  } catch (error) { logger.error({ err: error }, "Failed to persist automod event"); }
  const log = settings.modLogChannelId ? await message.guild.channels.fetch(settings.modLogChannelId).catch(() => null) : null;
  if (log?.isTextBased() && "send" in log) {
    await log.send({ content: "Automod " + (deleted ? "deleted" : "flagged") + " a message by " + message.author.tag + ". Rules: " + reason,
      allowedMentions: { parse: [] } }).catch(() => undefined);
  }
}
