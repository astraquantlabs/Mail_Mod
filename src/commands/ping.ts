import { SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
export const pingCommand: BotCommand = {
  name: "ping", description: "Show gateway latency and uptime.", access: "public", cooldownMs: 3000,
  slash: new SlashCommandBuilder().setName("ping").setDescription("Show gateway latency and uptime."),
  async execute(context) {
    const ping = context.client.ws.ping; const uptime = Math.floor((context.client.uptime ?? 0) / 1000);
    await context.reply("Pong! Gateway: " + ping.toFixed(0) + " ms · Uptime: " + Math.floor(uptime / 60) + "m " + (uptime % 60) + "s");
  },
};
