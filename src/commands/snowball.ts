import { SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { collectSnowballs, getSnowballStats, recordThrow, purchaseUpgrade, setSnowballOptOut, snowballLeaderboard } from "../modules/snowball/repository";
import { calculateHitChance, rollSnowballHit, SNOWBALL_UPGRADES } from "../modules/snowball/engine";
import { pickSnowballMessage } from "../modules/snowball/messages";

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
    if (!ctx.guildId) { await ctx.reply("Use this in a server."); return; }
    const [sub, arg] = ctx.args;
    const stats = getSnowballStats(ctx.guildId, ctx.userId);
    if (sub === "collect") {
      const result = collectSnowballs(ctx.guildId, ctx.userId);
      if (!result.ok) {
        await ctx.reply(result.reason === "cooldown" ? "Collection cooldown active. Try again later." :
          result.reason === "capacity" ? "Your snowball pockets are full." : "You opted out of Snowball.");
        return;
      }
      await ctx.reply(pickSnowballMessage("collect") + " Collected " + result.amount + " snowballs. Inventory: " + result.snowballs + ".");
      return;
    }
    if (sub === "stats") {
      await ctx.reply("Coins: " + stats.coins + " | Snowballs: " + stats.snowballs + " | Collected: " + stats.collected +
        " | Hits: " + stats.hits + " | Misses: " + stats.misses + " | Accuracy: " +
        (stats.hits + stats.misses ? Math.round(stats.hits / (stats.hits + stats.misses) * 100) : 0) + "%");
      return;
    }
    if (sub === "leaderboard") {
      const rows = snowballLeaderboard(ctx.guildId);
      await ctx.reply(rows.length ? rows.map((row,i) => (i+1) + ". <@" + row.user_id + "> — " + row.coins + " coins").join("\n") : "No Snowball scores yet.");
      return;
    }
    if (sub === "throw") {
      const target = arg?.match(/\d{17,20}/u)?.[0];
      if (!target || target === ctx.userId) { await ctx.reply("Mention another member."); return; }
      const targetMember = await ctx.client.guilds.fetch(ctx.guildId).then(g => g.members.fetch(target)).catch(() => null);
      if (!targetMember || targetMember.user.bot) { await ctx.reply("Choose a real server member, not a bot."); return; }
      const hit = rollSnowballHit(Math.random(), stats.upgrades.aim ?? 0);
      const result = recordThrow(ctx.guildId, ctx.userId, target, hit);
      if (result !== "ok") {
        await ctx.reply(result === "target_opted_out" ? "That member opted out of Snowball." :
          result === "attacker_opted_out" ? "You opted out of Snowball." : "You need at least one snowball.");
        return;
      }
      await ctx.reply(pickSnowballMessage(hit ? "hit" : "miss") + (hit ? " You earned one coin." : ""));
      return;
    }
    if (sub === "upgrade" && arg && Object.hasOwn(SNOWBALL_UPGRADES, arg)) {
      const result = purchaseUpgrade(ctx.guildId, ctx.userId, arg);
      await ctx.reply(result === "ok" ? "Upgrade purchased: " + arg + "." :
        result === "max_level" ? "That upgrade is at its maximum level." :
        result === "opted_out" ? "Re-enable Snowball participation before buying upgrades." :
        result === "insufficient_funds" ? "Not enough coins." : "Invalid upgrade.");
      return;
    }
    if (sub === "privacy") {
      const optedOut = arg === "true";
      setSnowballOptOut(ctx.guildId, ctx.userId, optedOut);
      await ctx.reply("Snowball participation " + (optedOut ? "disabled" : "enabled") + ".");
      return;
    }
    await ctx.reply("Use snowball collect, stats, leaderboard, throw @member, upgrade <item>, or privacy <true|false>. Hit chance: " + Math.round(calculateHitChance(stats.upgrades.aim ?? 0) * 100) + "%.");
  },
};
