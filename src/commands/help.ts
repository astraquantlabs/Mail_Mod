import {
  ActionRowBuilder, ComponentType, EmbedBuilder, StringSelectMenuBuilder,
  type Message, SlashCommandBuilder,
} from "discord.js";
import type { BotCommand, HelpCategory } from "../core/command-types";
import type { CommandRegistry } from "../core/command-registry";
import { hasAccess } from "../core/permission-guard";
import { infoEmbed, GREEN_ARROW_DOWN } from "../embeds";

const CATEGORY_META: Record<HelpCategory, { icon: string; description: string }> = {
  Basic: { icon: "✨", description: "Useful everyday server and bot utilities." },
  Moderation: { icon: "🛡️", description: "Staff tools for member and channel moderation." },
  CustCommands: { icon: "⚙️", description: "Custom command tools." },
  Infractions: { icon: "📋", description: "Warnings, cases, and infraction history." },
  Reminders: { icon: "⏰", description: "Reminder and scheduling commands." },
  Emoji: { icon: "😀", description: "Emoji utilities." },
  AntiRaid: { icon: "🔐", description: "Server security and anti-raid controls." },
  Fun: { icon: "🎮", description: "Games, challenges, and Snowball." },
  ServerAdmin: { icon: "🔧", description: "Server owner and administrator configuration." },
};

function visibleCommands(registry: CommandRegistry, member: Parameters<typeof hasAccess>[1]) {
  return registry.all().filter(command => hasAccess(command.access, member));
}

function visibleCategories(registry: CommandRegistry, member: Parameters<typeof hasAccess>[1]): HelpCategory[] {
  const visible = new Set(visibleCommands(registry, member).map(command => command.category));
  return registry.categories().filter(category => visible.has(category));
}

export function formatCommandEntry(command: BotCommand): string {
  const usage = (command.usage ?? "/" + command.name).slice(0, 300);
  const description = command.description.slice(0, 900);
  return "**/" + command.name + "**\n> " + description + "\n> Usage: " + usage;
}

function coverEmbed(registry: CommandRegistry, member: Parameters<typeof hasAccess>[1]): EmbedBuilder {
  const commands = visibleCommands(registry, member);
  const categories = visibleCategories(registry, member);
  const embed = infoEmbed("COMMAND CENTER", [
    "Welcome to **Programming Bot** — your server toolkit for programming, moderation, security, and games.",
    "",
    "**GETTING STARTED**",
    "• Use /help <command> for syntax, aliases, and permissions.",
    "• Choose a category below to browse its commands.",
    "• Prefix commands use your server's configured prefix.",
    "",
    "**COMMUNITY GUIDELINES**",
    "• Follow this server's rules and respect other members.",
    "• Do not spam, harass, or share malicious links.",
    "• Moderation and security actions may be logged by the server.",
    "",
    "Select a category to explore the command library " + GREEN_ARROW_DOWN,
  ].join("\n"));
  embed.addFields(
    { name: "📚 Command library", value: "**" + commands.length + "** available commands across **" + categories.length + "** categories.", inline: false },
    ...categories.slice(0, 9).map(category => {
      const meta = CATEGORY_META[category];
      const count = commands.filter(command => command.category === category).length;
      return { name: meta.icon + "  " + category + "  ·  " + count, value: meta.description, inline: true };
    }),
  );
  return embed;
}

function splitEmbeds(title: string, commands: BotCommand[], category: string): EmbedBuilder[] {
  const lines = commands.map(formatCommandEntry);
  const pages: EmbedBuilder[] = [];
  let body = "";
  for (const line of lines) {
    if (body && body.length + line.length + 2 > 3800) {
      pages.push(infoEmbed(title, body));
      body = "";
    }
    body += (body ? "\n\n" : "") + line;
  }
  if (body || pages.length === 0) pages.push(infoEmbed(title, body || "No commands are available in this category."));
  if (pages.length > 10) {
    const kept = pages.slice(0, 9);
    kept.push(infoEmbed("Command library • " + category, "This category contains too many commands to show in one message. Use /help command-name to view a specific command."));
    return kept;
  }
  return pages;
}

function menu(registry: CommandRegistry, member: Parameters<typeof hasAccess>[1], selected?: string): ActionRowBuilder<StringSelectMenuBuilder> {
  const categories = ["All", ...visibleCategories(registry, member)];
  const select = new StringSelectMenuBuilder()
    .setCustomId("programming-help-category")
    .setPlaceholder("Browse command categories")
    .addOptions(categories.map(category => {
      const meta = category === "All" ? null : CATEGORY_META[category as HelpCategory];
      return {
        label: category === "All" ? "All commands" : category,
        description: category === "All" ? "Browse every command you can access" : meta?.description.slice(0, 100) ?? "Browse this command category",
        value: category,
        ...(meta ? { emoji: meta.icon } : {}),
        default: category === selected,
      };
    }));
  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select);
}

function categoryCommands(registry: CommandRegistry, category: string, member: Parameters<typeof hasAccess>[1]) {
  return visibleCommands(registry, member).filter(command => category === "All" || command.category === category);
}

function commandDetail(command: BotCommand): EmbedBuilder {
  const embed = infoEmbed("/" + command.name, command.description.slice(0, 4096));
  embed.addFields(
    { name: "Usage", value: (command.usage ?? "/" + command.name).slice(0, 1024), inline: false },
    { name: "Aliases", value: command.aliases?.join(", ").slice(0, 1024) || "None", inline: true },
    { name: "Category", value: command.category ?? "Basic", inline: true },
    {
      name: "Required permissions",
      value: command.access === "admin" ? "Server owner or Administrator / Manage Server"
        : command.access === "staff" ? "Configured staff role or Administrator" : "None",
      inline: false,
    },
  );
  return embed;
}

export function createHelpCommand(registry: CommandRegistry): BotCommand {
  return {
    name: "help",
    description: "Open the command center and browse commands by category.",
    aliases: ["commands"],
    category: "Basic",
    usage: "/help [query]",
    access: "public",
    slash: new SlashCommandBuilder().setName("help").setDescription("Open the command center.")
      .addStringOption(option => option.setName("query").setDescription("Command name or category").setRequired(false)),
    async execute(context) {
      const query = context.args.join(" ").trim().replace(/^\//u, "");
      if (query) {
        const command = registry.resolve(query);
        if (command) {
          if (!hasAccess(command.access, context.member)) {
            await context.replyEmbed(infoEmbed("Command not found", "No accessible command or category named **" + query + "** exists."));
            return;
          }
          await context.replyEmbed(commandDetail(command));
          return;
        }
        const category = query.toLowerCase() === "all"
          ? "All"
          : visibleCategories(registry, context.member).find(value => value.toLowerCase() === query.toLowerCase());
        if (!category) {
          await context.replyEmbed(infoEmbed("Command not found", "No accessible command or category named **" + query + "** exists."));
          return;
        }
        await context.replyEmbed(splitEmbeds("COMMAND LIBRARY • " + category.toUpperCase(), categoryCommands(registry, category, context.member), category));
        return;
      }

      const sent = await context.replyEmbed(coverEmbed(registry, context.member), [menu(registry, context.member)]) as Message;
      const collector = sent.createMessageComponentCollector({ componentType: ComponentType.StringSelect, time: 180_000 });
      collector.on("collect", async interaction => {
        if (interaction.customId !== "programming-help-category") return;
        if (interaction.user.id !== context.userId) {
          await interaction.reply({ embeds: [infoEmbed("This menu is not yours", "Run /help to open your own command center.")], ephemeral: true });
          return;
        }
        const selected = interaction.values[0] ?? "All";
        const allowed = selected === "All" || visibleCategories(registry, context.member).includes(selected as HelpCategory);
        if (!allowed) {
          await interaction.reply({ embeds: [infoEmbed("Category unavailable", "That category is not available to your account.")], ephemeral: true });
          return;
        }
        const embeds = splitEmbeds("COMMAND LIBRARY • " + selected.toUpperCase(), categoryCommands(registry, selected, context.member), selected);
        await interaction.update({ embeds, components: [menu(registry, context.member, selected)] });
      });
      collector.on("end", () => {
        const disabled = menu(registry, context.member);
        disabled.components[0]?.setDisabled(true);
        void sent.edit({ components: [disabled] }).catch(() => undefined);
      });
    },
  };
}
