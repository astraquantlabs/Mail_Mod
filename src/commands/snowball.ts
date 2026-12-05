import { SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { collectSnowballs, getSnowballStats, recordThrow, purchaseUpgrade, setSnowballOptOut, snowballLeaderboard } from "../modules/snowball/repository";
import { calculateHitChance, rollSnowballHit, SNOWBALL_UPGRADES } from "../modules/snowball/engine";
import { pickSnowballMessage } from "../modules/snowball/messages";
import { errorEmbed, infoEmbed, successEmbed, warnEmbed } from "../embeds";

const slash = new SlashCommandBuilder().setName("snowball").setDescription("Collect, throw, and upgrade snowballs.")
  .addSubcommand(s => s.setName("collect").setDescription("Collect snowballs."))
  .addSubcommand(s => s.setName("stats").setDescription("View your snowball stats."))
  .addSubcommand(s => s.setName("leaderboard").setDescription("Show the server leaderboard."))
  .addSubcommand(s => s.setName("throw").setDescription("Throw at a member.").addUserOption(o => o.setName("user").setDescription("Target").setRequired(true)))
  .addSubcommand(s => s.setName("upgrade").setDescription("Buy an upgrade.").addStringOption(o => o.setName("item").setDescription("Upgrade").setRequired(true).addChoices(
    {name:"Bigger Pockets",value:"pockets"},{name:"Snow Shovel",value:"shovel"},{name:"Aim Training",value:"aim"},{name:"Warm Mittens",value:"warmth"},
  )))
  .addSubcommand(s => s.setName("privacy").setDescription("Opt out of Snowball stats.").addBooleanOption(o => o.setName("enabled").setDescription("Opt out").setRequired(true)));

export const snowballCommand: BotCommand = {
  name:"snowball", description:"Collect, throw, stats, upgrades, leaderboard, and privacy.", access:"public", cooldownMs:1500, slash,
  async execute(ctx) {
    if (!ctx.guildId) { await ctx.replyEmbed(errorEmbed("Server only", "Use this command in a server.")); return; }
    const [sub, arg] = ctx.args;
    const stats = getSnowballStats(ctx.guildId, ctx.userId);
    if (sub === "collect") {
      const result = collectSnowballs(ctx.guildId, ctx.userId);
      if (!result.ok) {
        await ctx.replyEmbed(result.reason === "cooldown"
          ? warnEmbed("Collection cooldown", "You collected snowballs recently. Try again when the cooldown ends.")
          : result.reason === "capacity"
            ? warnEmbed("Pockets full", "Your inventory is full. Spend or upgrade before collecting more.")
            : errorEmbed("Snowball unavailable", "You opted out of Snowball. Re-enable participation to collect."));
        return;
      }
      await ctx.replyEmbed(successEmbed("Snowballs collected", pickSnowballMessage("collect") +
        "\n\n**Collected:** " + result.amount + "\n**Inventory:** " + result.snowballs));
      return;
    }
    if (sub === "stats") {
      const accuracy = stats.hits + stats.misses ? Math.round(stats.hits / (stats.hits + stats.misses) * 100) : 0;
      const embed = infoEmbed("Snowball statistics", "Your current server-wide Snowball profile.");
      embed.addFields(
        { name: "🪙 Coins", value: String(stats.coins), inline: true },
        { name: "❄️ Snowballs", value: String(stats.snowballs), inline: true },
        { name: "📦 Collected", value: String(stats.collected), inline: true },
        { name: "🎯 Hits", value: String(stats.hits), inline: true },
        { name: "💨 Misses", value: String(stats.misses), inline: true },
        { name: "📈 Accuracy", value: accuracy + "%", inline: true },
      );
      await ctx.replyEmbed(embed);
      return;
    }
    if (sub === "leaderboard") {
      const rows = snowballLeaderboard(ctx.guildId);
      const description = rows.length
        ? rows.map((row, index) => "**#" + (index + 1) + "**  <@" + row.user_id + "> — **" + row.coins + "** coins").join("\n")
        : "No Snowball scores yet. Use /snowball collect to get started.";
      await ctx.replyEmbed(infoEmbed("❄️ Snowball leaderboard", description));
      return;
    }
    if (sub === "throw") {
      const target = arg?.match(/\d{17,20}/u)?.[0];
      if (!target || target === ctx.userId) { await ctx.replyEmbed(errorEmbed("Invalid target", "Mention another server member to throw a snowball at.")); return; }
      const targetMember = await ctx.client.guilds.fetch(ctx.guildId).then(g => g.members.fetch(target)).catch(() => null);
      if (!targetMember || targetMember.user.bot) { await ctx.replyEmbed(errorEmbed("Invalid target", "Choose a real server member, not a bot.")); return; }
      const hit = rollSnowballHit(Math.random(), stats.upgrades.aim ?? 0);
      const result = recordThrow(ctx.guildId, ctx.userId, target, hit);
      if (result !== "ok") {
        await ctx.replyEmbed(result === "target_opted_out"
          ? warnEmbed("Target opted out", "That member does not participate in Snowball.")
          : result === "attacker_opted_out"
            ? errorEmbed("Snowball disabled", "You opted out of Snowball. Re-enable participation to throw.")
            : warnEmbed("No snowballs", "Collect snowballs before challenging another member."));
        return;
      }
      await ctx.replyEmbed(hit
        ? successEmbed("🎯 Direct hit!", pickSnowballMessage("hit") + "\n\nYou earned **1 coin**.")
        : infoEmbed("💨 Missed!", pickSnowballMessage("miss")));
      return;
    }
    if (sub === "upgrade" && arg && Object.hasOwn(SNOWBALL_UPGRADES, arg)) {
      const result = purchaseUpgrade(ctx.guildId, ctx.userId, arg);
      await ctx.replyEmbed(result === "ok"
        ? successEmbed("Upgrade purchased", "Your **" + arg + "** upgrade is ready.")
        : result === "max_level"
          ? warnEmbed("Maximum level reached", "That upgrade is already at its maximum level.")
          : result === "opted_out"
            ? errorEmbed("Snowball disabled", "Re-enable participation before buying upgrades.")
            : result === "insufficient_funds"
              ? warnEmbed("Not enough coins", "Collect coins by playing Snowball before purchasing this upgrade.")
              : errorEmbed("Invalid upgrade", "Choose one of the available Snowball upgrades."));
      return;
    }
    if (sub === "privacy") {
      const optedOut = arg === "true";
      setSnowballOptOut(ctx.guildId, ctx.userId, optedOut);
      await ctx.replyEmbed(successEmbed("Snowball privacy updated", "Participation is now **" + (optedOut ? "disabled" : "enabled") + "**."));
      return;
    }
    await ctx.replyEmbed(infoEmbed("❄️ Snowball", [
      "**Collect:** /snowball collect",
      "**Stats:** /snowball stats",
      "**Leaderboard:** /snowball leaderboard",
      "**Throw:** /snowball throw user:@member",
      "**Upgrade:** /snowball upgrade item:<item>",
      "**Privacy:** /snowball privacy enabled:<true|false>",
      "",
      "Hit chance: **" + Math.round(calculateHitChance(stats.upgrades.aim ?? 0) * 100) + "%**",
    ].join("\n")));
  },
};
