import { SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { infoEmbed, errorEmbed } from "../embeds";
import { env } from "../config/runtime";

function basic(name: string, description: string, slash: SlashCommandBuilder, execute: BotCommand["execute"]): BotCommand {
  return { name, description, category: "Basic", access: "public", slash, execute };
}

const stats = basic("stats", "Show uptime, latency, and memory usage.",
  new SlashCommandBuilder().setName("stats").setDescription("Show bot statistics."),
  async ctx => {
    const seconds = Math.floor((ctx.client.uptime ?? 0) / 1000);
    const memory = process.memoryUsage();
    await ctx.replyEmbed(infoEmbed("Bot statistics",
      "Uptime: " + Math.floor(seconds / 3600) + "h " + Math.floor(seconds % 3600 / 60) + "m\n" +
      "Latency: " + Math.max(0, Math.round(ctx.client.ws.ping)) + " ms\n" +
      "RSS: " + (memory.rss / 1048576).toFixed(1) + " MB"));
  });

const source = basic("source", "Link to the source code and website.",
  new SlashCommandBuilder().setName("source").setDescription("Show source code and website."),
  async ctx => ctx.replyEmbed(infoEmbed("Programming Bot source",
    "[GitHub repository](https://github.com/astraquantlabs/Mail_Mod)\n[Project website](https://python.discordserver.workers.dev/)")));

const branding = basic("branding", "Show official project branding and links.",
  new SlashCommandBuilder().setName("branding").setDescription("Show official project branding."),
  async ctx => ctx.replyEmbed(infoEmbed("Programming Bot • Official links",
    "[Source code](https://github.com/astraquantlabs/Mail_Mod)\n[Project website](https://python.discordserver.workers.dev/)")));

const invite = basic("invite", "Generate an invite link for this bot.",
  new SlashCommandBuilder().setName("invite").setDescription("Get the bot invite link."),
  async ctx => {
    const url = new URL("https://discord.com/oauth2/authorize");
    url.searchParams.set("client_id", env.DISCORD_APPLICATION_ID);
    url.searchParams.set("scope", "bot applications.commands");
    url.searchParams.set("permissions", "0");
    await ctx.replyEmbed(infoEmbed("Invite Programming Bot", "[Open invite link](" + url.toString() + ")"));
  });

const server = basic("server", "Show information about this server.",
  new SlashCommandBuilder().setName("server").setDescription("Show server information."),
  async ctx => {
    if (!ctx.guildId) { await ctx.replyEmbed(errorEmbed("Server only", "Use this command in a server.")); return; }
    const guild = await ctx.client.guilds.fetch(ctx.guildId);
    await ctx.replyEmbed(infoEmbed(guild.name, "ID: " + guild.id + "\nMembers: " + guild.memberCount + "\nCreated: " + guild.createdAt.toISOString()));
  });

export const basicCommands: BotCommand[] = [stats, source, branding, invite, server];
