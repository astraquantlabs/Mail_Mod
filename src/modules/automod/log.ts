import { EmbedBuilder, type Message } from "discord.js";
import { getGuildSettings } from "../../database/repositories/guild-settings";
export function automodLogChannelId(guildId: string): string | null {
  const settings = getGuildSettings(guildId), configured = settings.config.automodLogChannelId;
  return typeof configured === "string" && configured ? configured : settings.modLogChannelId;
}
export async function sendAutomodLog(message: Message, filter: string, heat: number, punishment: string): Promise<void> {
  if (!message.guild) return;
  const channelId = automodLogChannelId(message.guild.id);
  if (!channelId) return;
  const channel = await message.guild.channels.fetch(channelId).catch(() => null);
  if (!channel?.isTextBased() || !("send" in channel)) return;
  const embed = new EmbedBuilder().setColor(0xe67e22).setTitle("Automod action")
    .addFields(
      { name: "User", value: message.author.tag + " (" + message.author.id + ")", inline: true },
      { name: "Filter", value: filter, inline: true }, { name: "Heat", value: String(heat), inline: true },
      { name: "Punishment", value: punishment, inline: true },
      { name: "Message", value: (message.content || "[no text]").slice(0, 900), inline: false },
      { name: "Jump", value: "[Open message](" + message.url + ")", inline: false },
    ).setTimestamp();
  await channel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => undefined);
}
const deleteTimers = new Set<ReturnType<typeof setTimeout>>();
const MAX_DELETE_TIMERS = 1_000;
export async function sendAutomodNotice(message: Message, text: string): Promise<void> {
  const channel = message.channel;
  if (!channel.isTextBased() || !("send" in channel)) return;
  const sent = await channel.send({ content: text, allowedMentions: { parse: [] } }).catch(() => null);
  if (!sent || deleteTimers.size >= MAX_DELETE_TIMERS) return;
  const timer = setTimeout(() => {
    deleteTimers.delete(timer);
    void sent.delete().catch(() => undefined);
  }, 5_000);
  deleteTimers.add(timer);
  timer.unref?.();
}
