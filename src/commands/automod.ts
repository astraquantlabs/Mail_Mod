import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits, SlashCommandBuilder, type Message } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { hasAccess } from "../core/permission-guard";
import { errorEmbed, infoEmbed, successEmbed } from "../embeds";
import { getGuildSettings, setAutomodEnabled, updateGuildConfig } from "../database/repositories/guild-settings";
import { DEFAULT_AUTOMOD_POLICY, readAutomodPolicy } from "../modules/automod/config";
import { AUTOMOD_FILTERS, type AutomodFilterId } from "../modules/automod/settings";
import { changeWhitelist, imageModerationAvailable, normalizeWhitelistTarget, readWhitelist, resetAutomodConfig, saveFilterSettings, setFilterEnabled, getFilterSettings } from "../modules/automod/filter-config";
import { clearGuildHeat } from "../modules/automod/filter-mode";
import { openMasterSettingsPanel, openSetupAutomodPanel } from "../modules/automod/panel-handlers";

const slash = new SlashCommandBuilder().setName("automod").setDescription("Configure automatic moderation.")
  .addSubcommand(s => s.setName("status").setDescription("Show the legacy score and strike policy."))
  .addSubcommand(s => s.setName("enable").setDescription("Open the filter setup panel and enable automod."))
  .addSubcommand(s => s.setName("disable").setDescription("Disable all automod filters."))
  .addSubcommand(s => s.setName("settings").setDescription("Open punishment and heat settings."))
  .addSubcommand(s => s.setName("manage").setDescription("Enable, disable, or inspect one filter.")
    .addStringOption(o => o.setName("filter").setDescription("Filter").setRequired(true).addChoices(...AUTOMOD_FILTERS.map(f => ({ name: f.label, value: f.id }))))
    .addStringOption(o => o.setName("action").setDescription("Action").setRequired(true).addChoices({ name: "on", value: "on" }, { name: "off", value: "off" }, { name: "status", value: "status" })))
  .addSubcommand(s => s.setName("whitelist").setDescription("Add or remove a whitelist entry.")
    .addStringOption(o => o.setName("action").setDescription("Add or remove").setRequired(true).addChoices({ name: "add", value: "add" }, { name: "remove", value: "remove" }))
    .addStringOption(o => o.setName("kind").setDescription("Entry type").setRequired(true).addChoices({ name: "channel", value: "channel" }, { name: "role", value: "role" }, { name: "user", value: "user" }, { name: "domain", value: "domain" }))
    .addStringOption(o => o.setName("target").setDescription("Mention, ID, or domain").setRequired(true)))
  .addSubcommand(s => s.setName("wlshow").setDescription("Show whitelist entries."))
  .addSubcommand(s => s.setName("logging").setDescription("Set the automod log channel, or use off.").addStringOption(o => o.setName("target").setDescription("Text channel mention/ID or off").setRequired(true)))
  .addSubcommand(s => s.setName("reset").setDescription("Reset all filter settings and whitelist entries."))
  .addSubcommand(s => s.setName("threshold").setDescription("Set legacy deletion threshold.").addIntegerOption(o => o.setName("score").setDescription("50–100").setMinValue(50).setMaxValue(100).setRequired(true)))
  .addSubcommand(s => s.setName("escalation").setDescription("Configure legacy timeout escalation.")
    .addIntegerOption(o => o.setName("first_strikes").setDescription("1–20").setMinValue(1).setMaxValue(20).setRequired(true))
    .addIntegerOption(o => o.setName("first_minutes").setDescription("1–40320 minutes").setMinValue(1).setMaxValue(40320).setRequired(true))
    .addIntegerOption(o => o.setName("second_strikes").setDescription("2–30, higher than first").setMinValue(2).setMaxValue(30).setRequired(true))
    .addIntegerOption(o => o.setName("second_minutes").setDescription("1–40320 minutes").setMinValue(1).setMaxValue(40320).setRequired(true)));
function policyDescription(policy: ReturnType<typeof readAutomodPolicy>): string {
  return ["Delete threshold: " + policy.deleteThreshold + "/100", "First timeout: " + policy.firstTimeoutStrikes + " strikes → " + policy.firstTimeoutMinutes + " minutes", "Second timeout: " + policy.secondTimeoutStrikes + " strikes → " + policy.secondTimeoutMinutes + " minutes", "Only successfully deleted messages create automod strikes. Review-only findings remain non-punitive."].join("\n");
}
function resolveFilter(value: string | undefined): AutomodFilterId | null {
  const normalized = (value ?? "").trim().toLowerCase().replace(/[\s-]+/gu, "_");
  return AUTOMOD_FILTERS.find(f => f.id === normalized || f.label.toLowerCase().replace(/[\s-]+/gu, "_") === normalized)?.id ?? null;
}
function overview(): ReturnType<typeof infoEmbed> {
  return infoEmbed("Automod command center", [
    "**Automod**", "**/automod enable** — open the filter setup panel", "**/automod disable** — turn off every filter",
    "**/automod settings** — configure punishment and heat", "**/automod manage <filter> <on|off|status>** — manage one filter",
    "**/automod whitelist <add|remove> <kind> <target>** — manage exemptions", "**/automod wlshow** — list whitelist entries",
    "**/automod logging <#channel|off>** — configure logging", "**/automod reset** — reset automod configuration",
    "**/automod status|threshold|escalation** — legacy score policy", "",
    "**Word Blacklist**", "**/blword add <words>** — add comma/newline-separated terms",
    "**/blword remove <word>** — remove a term", "**/blword show** — list configured terms",
    "**/blword guide** — explain matching behavior", "**/blword reset** — clear all configured terms",
  ].join("\n"));
}
async function confirmReset(ctx: Parameters<BotCommand["execute"]>[0]): Promise<void> {
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("automod-reset:confirm").setLabel("Confirm").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId("automod-reset:cancel").setLabel("Cancel").setStyle(ButtonStyle.Secondary));
  const sent = await ctx.replyEmbed(infoEmbed("Reset automod?", "This clears filter settings, whitelist entries, and custom blocked terms. This cannot be undone."), [row]) as Message;
  const collector = sent.createMessageComponentCollector({ time: 30_000, max: 1 });
  collector.on("collect", async interaction => {
    const member = interaction.guild ? await interaction.guild.members.fetch(interaction.user.id).catch(() => null) : null;
    if (interaction.user.id !== ctx.userId || !hasAccess("admin", member)) { await interaction.reply({ embeds: [errorEmbed("Not authorized", "Only the administrator who opened this confirmation can use it.")], ephemeral: true }); return; }
    if (interaction.customId.endsWith("cancel")) { await interaction.update({ embeds: [infoEmbed("Reset cancelled", "No automod settings were changed.")], components: [] }); return; }
    if (!ctx.guildId) return;
    resetAutomodConfig(ctx.guildId); setAutomodEnabled(ctx.guildId, false); clearGuildHeat(ctx.guildId);
    await interaction.update({ embeds: [successEmbed("Automod reset", "All filter settings, whitelist entries, and custom blocked terms were reset.")], components: [] });
  });
  collector.on("end", () => { void sent.edit({ components: [] }).catch(() => undefined); });
}
export const automodCommand: BotCommand = {
  name: "automod", description: "Configure filter-based automod and the legacy score policy.",
  category: "ServerAdmin", usage: "/automod [enable|disable|settings|manage|whitelist|wlshow|logging|reset|status|threshold|escalation]", access: "admin", slash,
  async execute(ctx) {
    if (!ctx.guildId || !ctx.member) { await ctx.replyEmbed(errorEmbed("Server only", "Configure automod inside a server.")); return; }
    const [subcommand, ...values] = ctx.args;
    if (!subcommand) { await ctx.replyEmbed(overview()); return; }
    if (subcommand === "enable") {
      setAutomodEnabled(ctx.guildId, true);
      saveFilterSettings(ctx.guildId, getFilterSettings(ctx.guildId));
      await openSetupAutomodPanel(ctx); return;
    }
    if (subcommand === "disable") {
      for (const filter of AUTOMOD_FILTERS) setFilterEnabled(ctx.guildId, filter.id, false);
      setAutomodEnabled(ctx.guildId, false);
      await ctx.replyEmbed(successEmbed("Automod disabled", "All fourteen filters have been turned off.")); return;
    }
    if (subcommand === "settings") { await openMasterSettingsPanel(ctx); return; }
    if (subcommand === "manage") {
      const id = resolveFilter(values[0]), action = values[1]?.toLowerCase();
      if (!id || !["on", "off", "status"].includes(action ?? "")) { await ctx.replyEmbed(errorEmbed("Invalid usage", "Use /automod manage <filter> <on|off|status>.")); return; }
      const current = getFilterSettings(ctx.guildId);
      if (action === "status") {
        const setting = current[id];
        await ctx.replyEmbed(infoEmbed(AUTOMOD_FILTERS.find(f => f.id === id)!.label, "Status: " + (setting.enabled ? "ON" : "OFF") + "\nPunishment: " + setting.punishment + "\nHeat: " + setting.heat)); return;
      }
      if (id === "image_moderation" && action === "on" && !imageModerationAvailable(ctx.guildId)) {
        await ctx.replyEmbed(errorEmbed("Premium feature", "Image Moderation requires a guild ID in PREMIUM_GUILD_IDS and OPENAI_API_KEY.")); return;
      }
      setFilterEnabled(ctx.guildId, id, action === "on"); setAutomodEnabled(ctx.guildId, true);
      await ctx.replyEmbed(successEmbed("Filter updated", id + " is now " + action!.toUpperCase() + ".")); return;
    }
    if (subcommand === "whitelist") {
      const action = values[0], kind = values[1] as "channel" | "role" | "user" | "domain", raw = values.slice(2).join(" ");
      if ((action !== "add" && action !== "remove") || !["channel", "role", "user", "domain"].includes(kind) || !raw) {
        await ctx.replyEmbed(errorEmbed("Invalid usage", "Use /automod whitelist <add|remove> <channel|role|user|domain> <target>.")); return;
      }
      const target = normalizeWhitelistTarget(kind, raw);
      if (!target) { await ctx.replyEmbed(errorEmbed("Invalid target", "Provide a valid mention, Discord ID, or domain.")); return; }
      const guild = await ctx.client.guilds.fetch(ctx.guildId);
      if (kind === "channel") {
        const channel = await guild.channels.fetch(target).catch(() => null);
        if (!channel || (channel.type !== ChannelType.GuildText && channel.type !== ChannelType.GuildAnnouncement)) { await ctx.replyEmbed(errorEmbed("Invalid channel", "That text channel does not exist in this server.")); return; }
      } else if (kind === "role" && !await guild.roles.fetch(target).catch(() => null)) {
        await ctx.replyEmbed(errorEmbed("Invalid role", "That role does not exist in this server.")); return;
      }
      const result = changeWhitelist(ctx.guildId, kind, target, action);
      const messages = { ok: "Whitelist updated.", exists: "That entry is already whitelisted.", missing: "That entry is not in the whitelist.", full: "Whitelist limit reached (500 entries).", invalid: "Invalid target." };
      await ctx.replyEmbed(result === "ok" ? successEmbed("Whitelist updated", messages[result]) : infoEmbed("Whitelist unchanged", messages[result])); return;
    }
    if (subcommand === "wlshow") {
      const lines = readWhitelist(ctx.guildId).map(entry => entry.kind === "channel" ? "<#" + entry.value + ">" : entry.kind === "role" ? "<@&" + entry.value + ">" : entry.kind === "user" ? "<@" + entry.value + ">" : entry.value);
      await ctx.replyEmbed(infoEmbed("Automod whitelist", lines.length ? lines.join("\n").slice(0, 4000) : "No whitelist entries configured.")); return;
    }
    if (subcommand === "logging") {
      const raw = values.join(" ").trim();
      if (!raw) { await ctx.replyEmbed(errorEmbed("Missing channel", "Provide a text channel mention/ID or off.")); return; }
      if (raw.toLowerCase() === "off") { updateGuildConfig(ctx.guildId, { automodLogChannelId: null }); await ctx.replyEmbed(successEmbed("Automod logging disabled", "Logs now fall back to the configured mod-log channel.")); return; }
      const id = raw.match(/^(?:<#)?(\d{17,20})>?$/u)?.[1];
      const guild = await ctx.client.guilds.fetch(ctx.guildId);
      const channel = id ? await guild.channels.fetch(id).catch(() => null) : null;
      if (!channel || channel.type !== ChannelType.GuildText) { await ctx.replyEmbed(errorEmbed("Invalid log channel", "Select a text channel in this server.")); return; }
      const me = await guild.members.fetchMe();
      if (!channel.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
        await ctx.replyEmbed(errorEmbed("Missing permissions", "The bot needs View Channel, Send Messages, and Embed Links in that channel.")); return;
      }
      updateGuildConfig(ctx.guildId, { automodLogChannelId: channel.id });
      await ctx.replyEmbed(successEmbed("Automod logging configured", "Automod logs will be sent to <#" + channel.id + ">.")); return;
    }
    if (subcommand === "reset") { await confirmReset(ctx); return; }
    const current = readAutomodPolicy(getGuildSettings(ctx.guildId).config.automodPolicy);
    if (subcommand === "status") { await ctx.replyEmbed(infoEmbed("Automod legacy policy", policyDescription(current))); return; }
    let next = { ...current };
    if (subcommand === "threshold") {
      const score = Number(values[0]);
      if (!Number.isInteger(score) || score < 50 || score > 100) { await ctx.replyEmbed(errorEmbed("Invalid threshold", "Deletion threshold must be an integer from 50 to 100.")); return; }
      next.deleteThreshold = score;
    } else if (subcommand === "escalation") {
      next = { ...next, firstTimeoutStrikes: Number(values[0] ?? ""), firstTimeoutMinutes: Number(values[1] ?? ""), secondTimeoutStrikes: Number(values[2] ?? ""), secondTimeoutMinutes: Number(values[3] ?? "") };
      const validated = readAutomodPolicy(next);
      if (JSON.stringify(validated) !== JSON.stringify(next)) { await ctx.replyEmbed(errorEmbed("Invalid escalation", "Use valid strike counts and timeout durations (1–40320 minutes).")); return; }
    } else { await ctx.replyEmbed(errorEmbed("Unknown option", "Use enable, disable, settings, manage, whitelist, wlshow, logging, reset, status, threshold, or escalation.")); return; }
    updateGuildConfig(ctx.guildId, { automodPolicy: next });
    await ctx.replyEmbed(successEmbed("Automod policy saved", policyDescription(next)));
  },
};
export { DEFAULT_AUTOMOD_POLICY };
