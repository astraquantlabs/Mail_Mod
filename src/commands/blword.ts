import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType, SlashCommandBuilder, type Message } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { hasAccess } from "../core/permission-guard";
import { errorEmbed, infoEmbed, successEmbed } from "../embeds";
import { addBlockedTerms, getBlockedTerms, removeBlockedTerm, resetBlockedTerms, MAX_BLOCKED_TERM_LENGTH, MAX_BLOCKED_TERMS } from "../modules/automod/filter-config";

const slash = new SlashCommandBuilder().setName("blword").setDescription("Manage the server automod word blacklist.")
  .addSubcommand(s => s.setName("add").setDescription("Add comma- or newline-separated terms.")
    .addStringOption(o => o.setName("words").setDescription("Words or phrases to add").setRequired(true)))
  .addSubcommand(s => s.setName("remove").setDescription("Remove a configured term.")
    .addStringOption(o => o.setName("word").setDescription("Exact term to remove").setRequired(true)))
  .addSubcommand(s => s.setName("show").setDescription("Show configured blocked terms."))
  .addSubcommand(s => s.setName("guide").setDescription("Explain how blocked-term matching works."))
  .addSubcommand(s => s.setName("reset").setDescription("Remove every configured blocked term."));

function guideEmbed() {
  return infoEmbed("Blacklist matching guide", [
    "The matcher applies Unicode NFKC normalization, removes zero-width characters, and normalizes common Cyrillic/Greek lookalikes and common leetspeak substitutions.",
    "It also checks separator insertion and selected short-fragment evasion patterns, then uses whole-word or phrase matching to reduce accidental substring matches.",
    "This is not a wildcard or regular-expression system. Add the actual word or phrase you want matched.",
    "False positives are possible. Test new terms with ordinary words before enabling the filter in a busy server.",
    "Limits: " + MAX_BLOCKED_TERMS + " terms per server; " + MAX_BLOCKED_TERM_LENGTH + " characters per term.",
  ].join("\n"));
}
async function resetConfirmation(ctx: Parameters<BotCommand["execute"]>[0]): Promise<void> {
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("blword-reset:confirm").setLabel("Confirm").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId("blword-reset:cancel").setLabel("Cancel").setStyle(ButtonStyle.Secondary),
  );
  const sent = await ctx.replyEmbed(infoEmbed("Reset word blacklist?", "This permanently clears all configured blocked terms for this server."), [row]) as Message;
  const collector = sent.createMessageComponentCollector({ time: 30_000, max: 1 });
  collector.on("collect", async interaction => {
    const member = interaction.guild ? await interaction.guild.members.fetch(interaction.user.id).catch(() => null) : null;
    if (interaction.user.id !== ctx.userId || !hasAccess("admin", member)) {
      await interaction.reply({ embeds: [errorEmbed("Not authorized", "Only the administrator who opened this confirmation can use it.")], ephemeral: true }); return;
    }
    if (interaction.customId.endsWith("cancel")) {
      await interaction.update({ embeds: [infoEmbed("Reset cancelled", "No blocked terms were changed.")], components: [] }); return;
    }
    if (!ctx.guildId) return;
    resetBlockedTerms(ctx.guildId);
    await interaction.update({ embeds: [successEmbed("Blacklist reset", "All configured blocked terms were removed.")], components: [] });
  });
  collector.on("end", () => { void sent.edit({ components: [] }).catch(() => undefined); });
}
export const blwordCommand: BotCommand = {
  name: "blword",
  description: "Add, remove, inspect, and reset custom automod blocked terms.",
  category: "ServerAdmin",
  usage: "/blword [add|remove|show|guide|reset]",
  access: "admin",
  slash,
  async execute(ctx) {
    if (!ctx.guildId) { await ctx.replyEmbed(errorEmbed("Server only", "Use blword inside a server.")); return; }
    const [subcommand, ...values] = ctx.args;
    if (!subcommand) {
      await ctx.replyEmbed(infoEmbed("Word blacklist", [
        "**/blword add <words>** — add comma/newline-separated terms",
        "**/blword remove <word>** — remove one exact term",
        "**/blword show** — browse configured terms",
        "**/blword guide** — explain normalization and matching",
        "**/blword reset** — clear all terms after confirmation",
      ].join("\n"))); return;
    }
    if (subcommand === "guide") { await ctx.replyEmbed(guideEmbed()); return; }
    if (subcommand === "add") {
      const raw = values.join(" ");
      const terms = raw.split(/[,\n]/u).map(term => term.trim()).filter(Boolean);
      if (!terms.length) { await ctx.replyEmbed(errorEmbed("No terms supplied", "Provide one or more comma- or newline-separated words or phrases.")); return; }
      const result = addBlockedTerms(ctx.guildId, terms);
      const skipped = result.skipped.length ? "\nSkipped: " + result.skipped.slice(0, 12).map(item => item.slice(0, 50)).join(", ") : "";
      await ctx.replyEmbed(successEmbed("Blacklist updated", "Added: " + result.added.length + "\nSkipped: " + result.skipped.length + skipped)); return;
    }
    if (subcommand === "remove") {
      const word = values.join(" ").trim();
      if (!word) { await ctx.replyEmbed(errorEmbed("Missing word", "Provide the exact word or phrase to remove.")); return; }
      const removed = removeBlockedTerm(ctx.guildId, word);
      await ctx.replyEmbed(removed ? successEmbed("Term removed", "Removed the configured term.") : infoEmbed("Term not found", "That exact term is not in the blacklist.")); return;
    }
    if (subcommand === "show") {
      const terms = getBlockedTerms(ctx.guildId);
      if (!terms.length) { await ctx.replyEmbed(infoEmbed("Word blacklist", "No custom blocked terms are configured.")); return; }
      const pageSize = 20;
      let page = 0;
      const pageCount = Math.ceil(terms.length / pageSize);
      const build = () => infoEmbed("Word blacklist • " + (page + 1) + "/" + pageCount,
        terms.slice(page * pageSize, (page + 1) * pageSize).map((term, index) => (page * pageSize + index + 1) + ". " + term).join("\n"));
      const controls = () => new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId("blword-page:prev").setLabel("Previous").setStyle(ButtonStyle.Secondary).setDisabled(page === 0),
        new ButtonBuilder().setCustomId("blword-page:next").setLabel("Next").setStyle(ButtonStyle.Secondary).setDisabled(page >= pageCount - 1),
      );
      const sent = await ctx.replyEmbed(build(), [controls()]) as Message;
      const collector = sent.createMessageComponentCollector({ componentType: ComponentType.Button, time: 180_000 });
      collector.on("collect", async interaction => {
        const member = interaction.guild ? await interaction.guild.members.fetch(interaction.user.id).catch(() => null) : null;
        if (interaction.user.id !== ctx.userId || !hasAccess("admin", member)) {
          await interaction.reply({ embeds: [errorEmbed("Not authorized", "Only the administrator who opened this list can use it.")], ephemeral: true }); return;
        }
        if (interaction.customId === "blword-page:prev") page = Math.max(0, page - 1);
        else if (interaction.customId === "blword-page:next") page = Math.min(pageCount - 1, page + 1);
        else return;
        await interaction.update({ embeds: [build()], components: [controls()] });
      });
      collector.on("end", () => { void sent.edit({ components: [] }).catch(() => undefined); });
      return;
    }
    if (subcommand === "reset") { await resetConfirmation(ctx); return; }
    await ctx.replyEmbed(errorEmbed("Unknown option", "Use add, remove, show, guide, or reset."));
  },
};
