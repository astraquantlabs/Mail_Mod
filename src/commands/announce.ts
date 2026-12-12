import { ChannelType, EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { errorEmbed, successEmbed } from "../embeds";

export function parsePrefixAnnouncement(args: string[]): { channelId: string; title: string; body: string } | null {
  const parts = args.join(" ").split("|").map(part => part.trim());
  const channelId = parts[0]?.match(/^<#(\d{17,20})>$/u)?.[1] ?? parts[0]?.match(/^(\d{17,20})$/u)?.[1];
  const title = parts[1] ?? "";
  const body = parts.slice(2).join(" | ");
  if (!channelId || !title || !body) return null;
  return { channelId, title, body };
}

const slash = new SlashCommandBuilder().setName("announce").setDescription("Publish an announcement embed in a server channel.")
  .addChannelOption(option => option.setName("channel").setDescription("Announcement destination").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
  .addStringOption(option => option.setName("title").setDescription("Announcement title (up to 256 characters)").setMaxLength(256).setRequired(true))
  .addStringOption(option => option.setName("message").setDescription("Announcement message").setMaxLength(4000).setRequired(true));

export const announceCommand: BotCommand = {
  name: "announce",
  description: "Publish an admin-only announcement embed in a selected channel.",
  category: "ServerAdmin",
  usage: "/announce channel title message | !announce #channel | title | message",
  access: "admin",
  slash,
  async execute(ctx) {
    if (!ctx.guildId) {
      await ctx.replyEmbed(errorEmbed("Server only", "Announcements can only be published inside a server."));
      return;
    }
    const parsed = ctx.args[1] === "|"
      ? parsePrefixAnnouncement(ctx.args)
      : (() => {
          const channelId = ctx.args[0]?.match(/\\d{17,20}/u)?.[0];
          const title = (ctx.args[1] ?? "").trim();
          const body = ctx.args.slice(2).join(" ").trim();
          return channelId && title && body && title.length <= 256 && body.length <= 4000
            ? { channelId, title, body } : null;
        })();
    if (!parsed) {
      await ctx.replyEmbed(errorEmbed("Invalid announcement", "Use /announce with channel, title and message, or !announce #channel | title | message."));
      return;
    }
    const destinationId = ctx.args[0]?.match(/\d{17,20}/u)?.[0];
    const destination = destinationId ? await ctx.client.channels.fetch(destinationId).catch(() => null) : null;
    if (!destination || !destination.isTextBased() || !("send" in destination) ||
        !("guildId" in destination) || destination.guildId !== ctx.guildId) {
      await ctx.replyEmbed(errorEmbed("Invalid channel", "Choose a text channel in this server."));
      return;
    }
    const guild = await ctx.client.guilds.fetch(ctx.guildId);
    const me = await guild.members.fetchMe();
    const permissions = destination.permissionsFor(me);
    if (!permissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
      await ctx.replyEmbed(errorEmbed("Missing permissions", "I need View Channel, Send Messages and Embed Links in the destination."));
      return;
    }
    const embed = new EmbedBuilder().setColor(0x3498db).setTitle(parsed.title.slice(0, 256))
      .setDescription(parsed.body.slice(0, 4000))
      .setAuthor({ name: "Programming Bot" }).setFooter({ text: "Server announcement" }).setTimestamp();
    try {
      await destination.send({ embeds: [embed], allowedMentions: { parse: [] } });
      await ctx.replyEmbed(successEmbed("Announcement published", "The announcement was sent to <#" + destination.id + ">."));
    } catch {
      await ctx.replyEmbed(errorEmbed("Announcement failed", "Discord rejected the message. Check channel permissions and try again."));
    }
  },
};
