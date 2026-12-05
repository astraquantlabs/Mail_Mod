import { SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { infoEmbed, errorEmbed } from "../embeds";
import { env } from "../config/runtime";

function basic(name: string, description: string, slash: BotCommand["slash"], execute: (context: Parameters<BotCommand["execute"]>[0]) => Promise<unknown>): BotCommand {
  return { name, description, category: "Basic", access: "public", slash, execute: async context => { await execute(context); } };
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


const ping = basic("ping", "Show bot latency.",
  new SlashCommandBuilder().setName("ping").setDescription("Show bot latency."),
  async ctx => ctx.replyEmbed(infoEmbed("Pong!", "Gateway latency: " + Math.max(0, Math.round(ctx.client.ws.ping)) + " ms")));

const members = basic("members", "Show the current server member count.",
  new SlashCommandBuilder().setName("members").setDescription("Show member count."),
  async ctx => {
    if (!ctx.guildId) { await ctx.replyEmbed(errorEmbed("Server only", "Use this command in a server.")); return; }
    const guild = await ctx.client.guilds.fetch(ctx.guildId);
    await ctx.replyEmbed(infoEmbed("Member count", "This server has " + guild.memberCount.toLocaleString() + " members."));
  });

const user = basic("user", "Show information about a server member.",
  new SlashCommandBuilder().setName("user").setDescription("Show user information.")
    .addUserOption(o => o.setName("member").setDescription("Member to inspect")),
  async ctx => {
    if (!ctx.guildId) { await ctx.replyEmbed(errorEmbed("Server only", "Use this command in a server.")); return; }
    const id = ctx.args[0]?.match(/\d{17,20}/u)?.[0] ?? ctx.userId;
    const guild = await ctx.client.guilds.fetch(ctx.guildId);
    const member = await guild.members.fetch(id).catch(() => null);
    if (!member) { await ctx.replyEmbed(errorEmbed("Member not found", "That user is not in this server.")); return; }
    await ctx.replyEmbed(infoEmbed("User information",
      "User: " + member.user.tag + "\nID: " + member.id + "\nBot: " + (member.user.bot ? "Yes" : "No") +
      "\nCreated: " + member.user.createdAt.toISOString() + "\nJoined: " + (member.joinedAt?.toISOString() ?? "Unknown")));
  });

const raw = basic("raw", "Show the raw content of a message by ID.",
  new SlashCommandBuilder().setName("raw").setDescription("Show raw message content.")
    .addStringOption(o => o.setName("message_id").setDescription("Message ID").setRequired(true)),
  async ctx => {
    const id = ctx.args[0]?.match(/\d{17,20}/u)?.[0];
    if (!id) { await ctx.replyEmbed(errorEmbed("Invalid message ID", "Provide a valid Discord message ID.")); return; }
    const channel = await ctx.client.channels.fetch(ctx.channelId).catch(() => null);
    if (!channel?.isTextBased() || !("messages" in channel)) { await ctx.replyEmbed(errorEmbed("Unsupported channel", "Messages cannot be fetched here.")); return; }
    const message = await channel.messages.fetch(id).catch(() => null);
    if (!message) { await ctx.replyEmbed(errorEmbed("Message not found", "The message is unavailable or inaccessible.")); return; }
    await ctx.replyEmbed(infoEmbed("Raw message content", "Message ID: " + id + "\nAuthor: <@" + message.author.id + ">\n" + (message.content || "[No text content]").slice(0, 3500)));
  });

const rules = basic("rules", "Link to the server rules channel.",
  new SlashCommandBuilder().setName("rules").setDescription("Show server rules.")
    .addIntegerOption(o => o.setName("number").setDescription("Optional rule number").setMinValue(1)),
  async ctx => {
    if (!ctx.guildId) { await ctx.replyEmbed(errorEmbed("Server only", "Use this command in a server.")); return; }
    const guild = await ctx.client.guilds.fetch(ctx.guildId);
    if (!guild.rulesChannelId) { await ctx.replyEmbed(infoEmbed("Server rules", "No rules channel is configured.")); return; }
    await ctx.replyEmbed(infoEmbed("Server rules", "Read the rules in <#" + guild.rulesChannelId + ">." +
      (ctx.args[0] ? "\nRequested rule: " + ctx.args[0] : "")));
  });


const afk = new Map<string, { reason: string; expiresAt: number | null }>();
const afkCommand = basic("afk", "Set your AFK status with an optional duration and reason.",
  new SlashCommandBuilder().setName("afk").setDescription("Set your AFK status.")
    .addStringOption(o => o.setName("duration").setDescription("Duration such as 2h or 1d"))
    .addStringOption(o => o.setName("reason").setDescription("AFK reason")),
  async ctx => {
    const first = ctx.args[0] ?? "";
    const match = /^(\d+)(m|h|d)$/iu.exec(first);
    let duration: number | null = null;
    if (match) {
      const amount = Number(match[1]);
      const unit = match[2]!.toLowerCase();
      const ms = amount * (unit === "m" ? 60000 : unit === "h" ? 3600000 : 86400000);
      if (Number.isSafeInteger(amount) && amount > 0 && ms <= 30 * 86400000) duration = ms;
    }
    if (first && !duration && ctx.args.length > 1) {
      await ctx.replyEmbed(errorEmbed("Invalid duration", "Use 30m, 2h, or 1d. Maximum duration is 30 days."));
      return;
    }
    const reason = (duration ? ctx.args.slice(1) : ctx.args).join(" ").slice(0, 300) || "AFK";
    afk.set(ctx.userId, { reason, expiresAt: duration ? Date.now() + duration : null });
    await ctx.replyEmbed(infoEmbed("AFK enabled", "Reason: " + reason));
  });


const pypi = basic("pypi", "Look up a Python package on PyPI.",
  new SlashCommandBuilder().setName("pypi").setDescription("Look up a PyPI package.")
    .addStringOption(o => o.setName("package").setDescription("Package name").setRequired(true)),
  async ctx => {
    const name = ctx.args[0]?.trim();
    if (!name || !/^[A-Za-z0-9_.-]{1,200}$/u.test(name)) {
      await ctx.replyEmbed(errorEmbed("Invalid package", "Provide a valid PyPI package name.")); return;
    }
    try {
      const response = await fetch("https://pypi.org/pypi/" + encodeURIComponent(name) + "/json", { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error(response.status === 404 ? "Package not found." : "PyPI request failed.");
      const data = await response.json() as { info: { name: string; version: string; summary: string; project_url: string } };
      await ctx.replyEmbed(infoEmbed(data.info.name + " • " + data.info.version, (data.info.summary || "No summary available.") + "\\n" + data.info.project_url));
    } catch (error) {
      await ctx.replyEmbed(errorEmbed("PyPI lookup failed", error instanceof Error ? error.message : "Try again later."));
    }
  });

const pep = basic("pep", "Open a Python Enhancement Proposal by number.",
  new SlashCommandBuilder().setName("pep").setDescription("Look up a Python PEP.")
    .addIntegerOption(o => o.setName("number").setDescription("PEP number").setMinValue(0).setMaxValue(9999).setRequired(true)),
  async ctx => {
    const number = Number(ctx.args[0]);
    if (!Number.isInteger(number) || number < 0 || number > 9999) {
      await ctx.replyEmbed(errorEmbed("Invalid PEP", "Provide a valid PEP number.")); return;
    }
    const padded = String(number).padStart(4, "0");
    await ctx.replyEmbed(infoEmbed("Python PEP " + number, "[Open PEP " + number + "](https://peps.python.org/pep-" + padded + "/)"));
  });

const docs = basic("docs", "Search the official Python documentation.",
  new SlashCommandBuilder().setName("docs").setDescription("Search Python documentation.")
    .addStringOption(o => o.setName("query").setDescription("Search query")),
  async ctx => {
    const query = ctx.args.join(" ").trim();
    const url = query ? "https://docs.python.org/3/search.html?q=" + encodeURIComponent(query) : "https://docs.python.org/3/";
    await ctx.replyEmbed(infoEmbed("Python documentation", "[Open Python documentation" + (query ? " search" : "") + "](" + url + ")"));
  });

const stackoverflow = basic("stackoverflow", "Search Stack Overflow for programming questions.",
  new SlashCommandBuilder().setName("stackoverflow").setDescription("Search Stack Overflow.")
    .addStringOption(o => o.setName("query").setDescription("Search query").setRequired(true)),
  async ctx => {
    const query = ctx.args.join(" ").trim();
    if (!query) { await ctx.replyEmbed(errorEmbed("Missing query", "Provide a search query.")); return; }
    await ctx.replyEmbed(infoEmbed("Stack Overflow search",
      "[Search for " + query.slice(0, 100) + "](https://stackoverflow.com/search?q=" + encodeURIComponent(query) + ")"));
  });

const charinfo = basic("charinfo", "Show Unicode code points for characters.",
  new SlashCommandBuilder().setName("charinfo").setDescription("Show Unicode character information.")
    .addStringOption(o => o.setName("characters").setDescription("Characters to inspect (up to 20)").setRequired(true)),
  async ctx => {
    const chars = [...ctx.args.join(" ")].slice(0, 20);
    if (!chars.length) { await ctx.replyEmbed(errorEmbed("Missing characters", "Provide one or more characters.")); return; }
    const lines = chars.map(char => char + " — U+" + char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0"));
    await ctx.replyEmbed(infoEmbed("Unicode character information", lines.join("\\n")));
  });

const snowflake = basic("snowflake", "Show creation timestamps for Discord snowflake IDs.",
  new SlashCommandBuilder().setName("snowflake").setDescription("Decode Discord snowflake IDs.")
    .addStringOption(o => o.setName("ids").setDescription("One or more Discord IDs").setRequired(true)),
  async ctx => {
    const ids = ctx.args.join(" ").split(/[\\s,]+/u).filter(Boolean).slice(0, 10);
    if (!ids.length || ids.some(id => !/^\\d{17,20}$/u.test(id))) {
      await ctx.replyEmbed(errorEmbed("Invalid snowflake", "Provide up to 10 valid Discord IDs.")); return;
    }
    const lines = ids.map(id => id + " — " + new Date(Number(BigInt(id) >> 22n) + 1420070400000).toISOString());
    await ctx.replyEmbed(infoEmbed("Discord snowflake timestamps", lines.join("\\n")));
  });

const zen = basic("zen", "Open The Zen of Python (PEP 20).",
  new SlashCommandBuilder().setName("zen").setDescription("Open The Zen of Python.")
    .addIntegerOption(o => o.setName("line").setDescription("Optional line number").setMinValue(1).setMaxValue(19)),
  async ctx => {
    const line = Number(ctx.args[0]);
    if (ctx.args[0] && (!Number.isInteger(line) || line < 1 || line > 19)) {
      await ctx.replyEmbed(errorEmbed("Invalid line", "Choose a line from 1 to 19.")); return;
    }
    await ctx.replyEmbed(infoEmbed("The Zen of Python", (ctx.args[0] ? "Requested line: " + line + "\\n" : "") + "[Read PEP 20](https://peps.python.org/pep-0020/)"));
  });

export const basicCommands: BotCommand[] = [afkCommand, ping, stats, source, branding, invite, server, members, user, raw, rules, pypi, pep, docs, stackoverflow, charinfo, snowflake, zen];

export function getAfkStatus(userId: string): { reason: string; expiresAt: number | null } | null {
  const status = afk.get(userId);
  if (!status) return null;
  if (status.expiresAt !== null && status.expiresAt <= Date.now()) {
    afk.delete(userId);
    return null;
  }
  return status;
}

export function clearAfkStatus(userId: string): boolean {
  return afk.delete(userId);
}
