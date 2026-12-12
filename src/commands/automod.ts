import { SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { getGuildSettings, updateGuildConfig } from "../database/repositories/guild-settings";
import { errorEmbed, infoEmbed, successEmbed } from "../embeds";
import { DEFAULT_AUTOMOD_POLICY, readAutomodPolicy } from "../modules/automod/config";

const slash = new SlashCommandBuilder().setName("automod").setDescription("Configure automatic moderation policy.")
  .addSubcommand(sub => sub.setName("status").setDescription("Show the current automod punishment policy."))
  .addSubcommand(sub => sub.setName("threshold").setDescription("Set the minimum finding score for message deletion.")
    .addIntegerOption(option => option.setName("score").setDescription("50–100; higher is more conservative").setMinValue(50).setMaxValue(100).setRequired(true)))
  .addSubcommand(sub => sub.setName("escalation").setDescription("Configure the two timeout escalation tiers.")
    .addIntegerOption(option => option.setName("first_strikes").setDescription("First tier: 1–20 strikes").setMinValue(1).setMaxValue(20).setRequired(true))
    .addIntegerOption(option => option.setName("first_minutes").setDescription("First timeout: 1–40320 minutes").setMinValue(1).setMaxValue(40320).setRequired(true))
    .addIntegerOption(option => option.setName("second_strikes").setDescription("Second tier: greater than first, up to 30").setMinValue(2).setMaxValue(30).setRequired(true))
    .addIntegerOption(option => option.setName("second_minutes").setDescription("Second timeout: 1–40320 minutes").setMinValue(1).setMaxValue(40320).setRequired(true)));

function policyDescription(policy: ReturnType<typeof readAutomodPolicy>): string {
  return [
    "Delete threshold: " + policy.deleteThreshold + "/100",
    "First timeout: " + policy.firstTimeoutStrikes + " strikes → " + policy.firstTimeoutMinutes + " minutes",
    "Second timeout: " + policy.secondTimeoutStrikes + " strikes → " + policy.secondTimeoutMinutes + " minutes",
    "Only successfully deleted messages create automod strikes. Review-only findings remain non-punitive.",
  ].join("\n");
}

export const automodCommand: BotCommand = {
  name: "automod",
  description: "View and configure automod deletion threshold and strike-based timeout escalation.",
  category: "ServerAdmin",
  usage: "/automod status|threshold|escalation",
  access: "admin",
  slash,
  async execute(ctx) {
    if (!ctx.guildId) {
      await ctx.replyEmbed(errorEmbed("Server only", "Configure automod inside a server."));
      return;
    }
    const [subcommand, ...values] = ctx.args;
    const current = readAutomodPolicy(getGuildSettings(ctx.guildId).config.automodPolicy);
    if (!subcommand || subcommand === "status") {
      await ctx.replyEmbed(infoEmbed("Automod policy", policyDescription(current)));
      return;
    }
    let next = { ...current };
    if (subcommand === "threshold") {
      const score = Number(values[0]);
      if (!Number.isInteger(score) || score < 50 || score > 100) {
        await ctx.replyEmbed(errorEmbed("Invalid threshold", "Deletion threshold must be an integer from 50 to 100."));
        return;
      }
      next.deleteThreshold = score;
    } else if (subcommand === "escalation") {
      const firstStrikes = Number(values[0] ?? "");
      const firstMinutes = Number(values[1] ?? "");
      const secondStrikes = Number(values[2] ?? "");
      const secondMinutes = Number(values[3] ?? "");
      next = { ...next, firstTimeoutStrikes: firstStrikes, firstTimeoutMinutes: firstMinutes,
        secondTimeoutStrikes: secondStrikes, secondTimeoutMinutes: secondMinutes };
      const validated = readAutomodPolicy(next);
      if (JSON.stringify(validated) !== JSON.stringify(next)) {
        await ctx.replyEmbed(errorEmbed("Invalid escalation", "Use 1–20 first-tier strikes, a 1–40320 minute timeout, a higher second-tier strike count up to 30, and a 1–40320 minute timeout."));
        return;
      }
    } else {
      await ctx.replyEmbed(errorEmbed("Unknown option", "Use status, threshold, or escalation."));
      return;
    }
    updateGuildConfig(ctx.guildId, { automodPolicy: next });
    await ctx.replyEmbed(successEmbed("Automod policy saved", policyDescription(next)));
  },
};

export { DEFAULT_AUTOMOD_POLICY };
