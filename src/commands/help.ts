import {
  ActionRowBuilder, ComponentType, EmbedBuilder, StringSelectMenuBuilder,
  type Message, SlashCommandBuilder,
} from "discord.js";
import type { BotCommand, HelpCategory } from "../core/command-types";
import type { CommandRegistry } from "../core/command-registry";
import { hasAccess } from "../core/permission-guard";
import { getGuildSettings } from "../database/repositories/guild-settings";
import { infoEmbed, GREEN_ARROW_DOWN } from "../embeds";

const CATEGORY_DESCRIPTIONS: Record<string, string> = {
  Basic: "Show help for only the Basic cog",
  Moderation: "Show help for only the Moderation cog",
  CustCommands: "Show help for only the CustCommands cog",
  Infractions: "Show help for only the Infractions cog",
  Reminders: "Show help for only the Reminders cog",
  Emoji: "Show help for only the Emoji cog",
  AntiRaid: "Show help for only the AntiRaid cog",
  Fun: "Show help for only the Fun cog",
  ServerAdmin: "Show help for only the ServerAdmin cog",
};

function coverEmbed(): EmbedBuilder {
  return infoEmbed("SERVER AND BOT RULES",
    "• No spamming, abusing.\n" +
    "• Don't send 18+/spam links.\n" +
    "• It is an open source bot, the data will go to the server owner.\n" +
    "• Follow Server Rules.\n" +
    "• Breaking them causes Moderation action.\n\n" +
    "HELP ->\n" +
    "• Click to see help commands " + GREEN_ARROW_DOWN);
}

function splitEmbeds(title: string, lines: string[]): EmbedBuilder[] {
  const embeds: EmbedBuilder[] = [];
  let body = "";
  for (const line of lines) {
    if (line.length > 4000) continue;
    if (body && body.length + line.length + 1 > 4000) {
      embeds.push(infoEmbed(title, body));
      body = "";
    }
    body += (body ? "\n" : "") + line;
  }
  if (body || embeds.length === 0) embeds.push(infoEmbed(title, body || "No commands available."));
  if (embeds.length > 10) {
    const kept = embeds.slice(0, 9);
    kept.push(infoEmbed(title, "The command list is too large to display in one Discord message. Use /help command-name to view an individual command."));
    return kept;
  }
  return embeds;
}

function commandLines(registry: CommandRegistry, category: string, member: Parameters<typeof hasAccess>[1]): string[] {
  const commands = registry.all().filter(command =>
    hasAccess(command.access, member) && (category === "All" || command.category === category));
  const groups = new Map<string, typeof commands>();
  for (const command of commands) {
    const group = groups.get(command.category) ?? [];
    group.push(command);
    groups.set(command.category, group);
  }
  const lines: string[] = [];
  for (const [name, entries] of groups) {
    lines.push("**" + name + "**");
    for (const command of entries) {
      const usage = command.usage ?? (command.args?.length ? command.args.join(" ") : "");
      lines.push("/" + command.name + (usage ? " " + usage : "") + "\n" + command.description);
    }
  }
  return lines;
}

function menu(registry: CommandRegistry, selected?: string): ActionRowBuilder<StringSelectMenuBuilder> {
  const categories = ["All", ...registry.categories()];
  const select = new StringSelectMenuBuilder()
    .setCustomId("programming-help-category")
    .setPlaceholder("Make a selection")
    .addOptions(categories.map(category => ({
      label: category,
      description: category === "All" ? "Show the complete command list" : (CATEGORY_DESCRIPTIONS[category] ?? "Show help for only the " + category + " cog"),
      value: category,
      default: category === selected,
    })));
  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select);
}

function commandDetail(command: BotCommand): EmbedBuilder {
  return infoEmbed("Command: /" + command.name,
    "**Description**\n" + command.description +
    "\n\n**Usage**\n" + (command.usage ?? "/" + command.name) +
    "\n\n**Aliases**\n" + (command.aliases?.join(", ") || "None") +
    "\n\n**Category**\n" + command.category +
    "\n\n**Required permissions**\n" +
    (command.access === "admin" ? "Server owner or Administrator / Manage Server" :
      command.access === "staff" ? "Configured staff role or Administrator" : "None"));
}

export function createHelpCommand(registry: CommandRegistry): BotCommand {
  return {
    name: "help",
    description: "Show the bot rules and interactive command help.",
    aliases: ["commands"],
    category: "Basic",
    usage: "/help [query]",
    access: "public",
    slash: new SlashCommandBuilder().setName("help").setDescription("Show command help.")
      .addStringOption(option => option.setName("query").setDescription("Command name or category").setRequired(false)),
    async execute(context) {
      const query = context.args.join(" ").trim().replace(/^\//u, "");
      if (query) {
        const command = registry.resolve(query);
        if (command) {
          if (!hasAccess(command.access, context.member)) {
            await context.replyEmbed(infoEmbed("Command unavailable", "You do not have permission to view this command."));
            return;
          }
          await context.replyEmbed(commandDetail(command));
          return;
        }
        const category = query.toLowerCase() === "all" ? "All" : registry.categories().find(value => value.toLowerCase() === query.toLowerCase());
        if (!category) {
          await context.replyEmbed(infoEmbed("Command not found", "No command or category named **" + query + "** exists."));
          return;
        }
        await context.replyEmbed(splitEmbeds("Command Help • Public Commands", commandLines(registry, category, context.member)));
        return;
      }

      const sent = await context.replyEmbed(coverEmbed(), [menu(registry)]) as Message;
      const collector = sent.createMessageComponentCollector({
        componentType: ComponentType.StringSelect,
        time: 180_000,
      });
      collector.on("collect", async interaction => {
        if (interaction.customId !== "programming-help-category") return;
        if (interaction.user.id !== context.userId) {
          await interaction.reply({ embeds: [infoEmbed("This menu is not yours", "Run /help to open your own help menu.")], ephemeral: true });
          return;
        }
        const selected = interaction.values[0] ?? "All";
        const embeds = splitEmbeds("Command Help • Public Commands", commandLines(registry, selected, context.member));
        await interaction.update({ embeds, components: [menu(registry, selected)] });
      });
      collector.on("end", () => {
        const disabled = menu(registry);
        disabled.components[0]?.setDisabled(true);
        void sent.edit({ components: [disabled] }).catch(() => undefined);
      });
    },
  };
}
