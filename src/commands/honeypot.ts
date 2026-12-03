import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { getGuildSettings, setHoneypotChannel } from "../database/repositories/guild-settings";
import { addAllowlistEntry, countAllowlistEntries, removeAllowlistEntry } from "../database/repositories/security";
import { translatableEmbed } from "../utils/translatable-embed";

function extractId(value: string | undefined): string | null {
  if (!value) return null;
  const match = value.match(/\d{17,20}/u);
  return match?.[0] ?? null;
}

const slash = new SlashCommandBuilder()
  .setName("honeypot")
  .setDescription("Configure the HONEY 🍯POT enforcement channel.")
  .addSubcommand((sub) => sub.setName("set").setDescription("Set the honeypot channel.")
    .addChannelOption((option) => option.setName("channel").setDescription("Text channel to protect.").addChannelTypes(ChannelType.GuildText).setRequired(true)))
  .addSubcommand((sub) => sub.setName("allow-bot").setDescription("Allow a trusted bot in the honeypot.")
    .addStringOption((option) => option.setName("bot_id").setDescription("Discord bot user ID.").setRequired(true)))
  .addSubcommand((sub) => sub.setName("remove-bot").setDescription("Remove a bot from the allowlist.")
    .addStringOption((option) => option.setName("bot_id").setDescription("Discord bot user ID.").setRequired(true)))
  .addSubcommand((sub) => sub.setName("status").setDescription("Show honeypot configuration."));

export const honeypotCommand: BotCommand = {
  name: "honeypot",
  description: "Configure HONEY 🍯POT and its explicit bot allowlist.",
  access: "admin",
  slash,
  async execute(context) {
    if (!context.guildId) { await context.reply("This command can only be used in a server."); return; }
    const guild = context.client.guilds.cache.get(context.guildId);
    if (!guild) { await context.reply("The server is not available in the bot cache. Try again shortly."); return; }
    const [subcommand, rawValue] = context.args;
    if (subcommand === "set") {
      const channelId = extractId(rawValue);
      if (!channelId) { await context.reply("Usage: !honeypot set #channel"); return; }
      const channel = await guild.channels.fetch(channelId).catch(() => null);
      if (!channel || channel.type !== ChannelType.GuildText) {
        await context.reply("Choose a text channel in this server."); return;
      }
      const botMember = await guild.members.fetchMe().catch(() => null);
      const channelPermissions = botMember ? channel.permissionsFor(botMember) : null;
      if (!botMember?.permissions.has(PermissionFlagsBits.BanMembers)) {
        await context.reply("I need the Ban Members permission before this channel can be activated."); return;
      }
      if (!channelPermissions?.has(PermissionFlagsBits.ViewChannel) ||
          !channelPermissions.has(PermissionFlagsBits.SendMessages) ||
          !channelPermissions.has(PermissionFlagsBits.EmbedLinks) ||
          !channelPermissions.has(PermissionFlagsBits.ManageMessages)) {
        await context.reply("I need View Channel, Send Messages, Embed Links, and Manage Messages in the selected channel."); return;
      }
      const payload = translatableEmbed("HONEY 🍯POT", "# Don't Message 🔴\nIt is for automation bots,\nMessages here trigger immediate enforcement.");
      try {
        await channel.send({ embeds: [payload.embed], components: payload.components });
        setHoneypotChannel(guild.id, channel.id);
        await context.reply("HONEY 🍯POT is now configured in " + channel.toString() + ". Human messages are not exempt for staff or administrators. Keep my highest role above every member you expect me to ban; Discord does not allow bots to ban the server owner.");
      } catch {
        await context.reply("I could not configure that channel. Check my View Channel, Send Messages, and Embed Links permissions.");
      }
      return;
    }
    if (subcommand === "allow-bot" || subcommand === "remove-bot") {
      const botId = extractId(rawValue);
      if (!botId) { await context.reply("Provide a valid Discord bot user ID."); return; }
      if (subcommand === "allow-bot") {
        const member = await guild.members.fetch(botId).catch(() => null);
        if (!member?.user.bot) { await context.reply("That ID is not a bot currently in this server."); return; }
        addAllowlistEntry(guild.id, "honeypot_bot", botId);
        await context.reply("Bot " + member.user.tag + " is now explicitly allowlisted for HONEY 🍯POT.");
      } else {
        removeAllowlistEntry(guild.id, "honeypot_bot", botId);
        await context.reply("Removed bot ID " + botId + " from the HONEY 🍯POT allowlist.");
      }
      return;
    }
    if (subcommand === "status") {
      const settings = getGuildSettings(guild.id);
      await context.reply("HONEY 🍯POT channel: " + (settings.honeypotChannelId ? "<#" + settings.honeypotChannelId + ">" : "not configured")
        + "\nExplicitly allowlisted bots: " + countAllowlistEntries(guild.id, "honeypot_bot"));
      return;
    }
    await context.reply("Usage: !honeypot set #channel | allow-bot <bot ID> | remove-bot <bot ID> | status");
  },
};
