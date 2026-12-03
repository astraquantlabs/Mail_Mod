import { SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import type { CommandRegistry } from "../core/command-registry";
import { hasAccess } from "../core/permission-guard";
export function createHelpCommand(registry: CommandRegistry): BotCommand {
  return {
    name: "help", description: "List commands available to you.", aliases: ["commands"], access: "public",
    slash: new SlashCommandBuilder().setName("help").setDescription("List commands available to you."),
    async execute(context) {
      const visible = registry.all().filter((command) => hasAccess(command.access, context.member));
      await context.reply("Programming Bot commands\n" + visible.map((command) => command.name + " — " + command.description).join("\n"));
    },
  };
}
