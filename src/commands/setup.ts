import {
  ActionRowBuilder, ChannelSelectMenuBuilder, ChannelType, ComponentType,
  ButtonBuilder, ButtonStyle, RoleSelectMenuBuilder, SlashCommandBuilder,
  type ButtonInteraction, type Message, type RoleSelectMenuInteraction, type ChannelSelectMenuInteraction,
} from "discord.js";
import type { BotCommand } from "../core/command-types";
import { validateStaffRoleSelection } from "../modules/modmail/access-policy";
import {
  getGuildSettings, setStaffRole, setModmailCategory, setModmailLogChannel,
  setModLogChannel, setHoneypotChannel, updateGuildConfig,
} from "../database/repositories/guild-settings";
import { infoEmbed, successEmbed, errorEmbed } from "../embeds";

type Setting = "staff-role" | "modmail-category" | "transcripts" | "subscribable-roles" |
  "mod-log" | "message-log" | "bait-channel" | "trusted-role" | "welcome-channel";

const labels: Array<{ id: Setting; label: string; kind: "role" | "channel" | "roles" | "category" }> = [
  { id: "staff-role", label: "Staff role", kind: "role" },
  { id: "modmail-category", label: "Modmail category", kind: "category" },
  { id: "transcripts", label: "Modmail transcripts", kind: "channel" },
  { id: "subscribable-roles", label: "Subscribable roles", kind: "roles" },
  { id: "mod-log", label: "Mod-log", kind: "channel" },
  { id: "message-log", label: "Message log", kind: "channel" },
  { id: "bait-channel", label: "Bait channel", kind: "channel" },
  { id: "trusted-role", label: "Trusted role", kind: "role" },
  { id: "welcome-channel", label: "Welcome channel", kind: "channel" },
];

function configuredValue(id: Setting, guildId: string): string {
  const settings = getGuildSettings(guildId);
  const config = settings.config;
  const value = id === "staff-role" ? settings.staffRoleId :
    id === "modmail-category" ? settings.modmailCategoryId :
    id === "transcripts" ? settings.modmailLogChannelId :
    id === "mod-log" ? settings.modLogChannelId :
    id === "bait-channel" ? settings.honeypotChannelId :
    id === "subscribable-roles" ? config.subscribableRoleIds :
    id === "message-log" ? config.messageLogChannelId :
    id === "trusted-role" ? config.trustedRoleId : config.welcomeChannelId;
  if (Array.isArray(value)) return value.length ? value.map(item => "<@&" + String(item) + ">").join(" ") : "not set";
  if (typeof value !== "string" || !value) return "not set";
  return id === "staff-role" || id === "subscribable-roles" || id === "trusted-role"
    ? "<@&" + value + ">" : (id === "modmail-category" ? "<#" + value + ">" : "<#" + value + ">");
}

function setupEmbed(guildId: string) {
  const settings = labels.map(item => ({ name: item.label, value: configuredValue(item.id, guildId), inline: false }));
  return infoEmbed("Set up Python D.S staff access for Modmail")
    .addFields(settings);
}

function settingButtons(): ActionRowBuilder<ButtonBuilder>[] {
  const rows: ActionRowBuilder<ButtonBuilder>[] = [];
  for (let i = 0; i < labels.length; i += 5) {
    rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(labels.slice(i, i + 5).map(item =>
      new ButtonBuilder().setCustomId("setup:" + item.id).setLabel(item.label).setStyle(ButtonStyle.Secondary))));
  }
  return rows;
}

function selector(setting: typeof labels[number]) {
  if (setting.kind === "role" || setting.kind === "roles") {
    const menu = new RoleSelectMenuBuilder().setCustomId("setup-select:" + setting.id)
      .setPlaceholder("Select " + setting.label.toLowerCase())
      .setMinValues(setting.kind === "roles" ? 0 : 1)
      .setMaxValues(setting.kind === "roles" ? 10 : 1);
    return new ActionRowBuilder<RoleSelectMenuBuilder>().addComponents(menu);
  }
  const menu = new ChannelSelectMenuBuilder().setCustomId("setup-select:" + setting.id)
    .setPlaceholder("Select " + setting.label.toLowerCase())
    .setMinValues(1).setMaxValues(1);
  if (setting.kind === "category") menu.setChannelTypes(ChannelType.GuildCategory);
  else menu.setChannelTypes(ChannelType.GuildText);
  return new ActionRowBuilder<ChannelSelectMenuBuilder>().addComponents(menu);
}

function saveSetting(guildId: string, setting: Setting, values: string[]): void {
  const value = values[0] ?? null;
  if (setting === "staff-role") setStaffRole(guildId, value);
  else if (setting === "modmail-category") setModmailCategory(guildId, value);
  else if (setting === "transcripts") setModmailLogChannel(guildId, value);
  else if (setting === "mod-log") setModLogChannel(guildId, value);
  else if (setting === "bait-channel") setHoneypotChannel(guildId, value);
  else {
    const key = setting === "subscribable-roles" ? "subscribableRoleIds" :
      setting === "message-log" ? "messageLogChannelId" :
      setting === "trusted-role" ? "trustedRoleId" : "welcomeChannelId";
    updateGuildConfig(guildId, { [key]: setting === "subscribable-roles" ? values : value });
  }
}

export const setupCommand: BotCommand = {
  name: "setup",
  description: "Configure staff access and server channels using the interactive setup panel.",
  category: "ServerAdmin",
  usage: "/setup",
  access: "admin",
  slash: new SlashCommandBuilder().setName("setup").setDescription("Open the server setup panel."),
  async execute(ctx) {
    if (!ctx.guildId) {
      await ctx.replyEmbed(errorEmbed("Server only", "Use setup inside a server."));
      return;
    }
    const guild = await ctx.client.guilds.fetch(ctx.guildId);
    const sent = await ctx.replyEmbed(setupEmbed(ctx.guildId), settingButtons()) as Message;
    const collector = sent.createMessageComponentCollector({ time: 600_000 });
    collector.on("collect", async interaction => {
      if (interaction.user.id !== ctx.userId) {
        await interaction.reply({ embeds: [errorEmbed("Not your setup panel", "Only the person who opened this panel can change these settings.")], ephemeral: true });
        return;
      }
      if (interaction.isButton()) {
        const setting = labels.find(item => interaction.customId === "setup:" + item.id);
        if (!setting) return;
        await interaction.reply({ embeds: [infoEmbed("Configure " + setting.label, "Choose the value using the selector below.")], components: [selector(setting)], ephemeral: true });
        const selectionMessage = await interaction.fetchReply();
        const selectionCollector = selectionMessage.createMessageComponentCollector({ time: 120_000, max: 1 });
        selectionCollector.on("collect", async selection => {
          if (selection.user.id !== ctx.userId) {
            await selection.reply({ embeds: [errorEmbed("Not your selector", "Only the setup owner can use this selector.")], ephemeral: true });
            return;
          }
          const selectedSetting = labels.find(item => selection.customId === "setup-select:" + item.id);
          if (!selectedSetting) return;
          let values: string[] = [];
          if (selection.isRoleSelectMenu()) {
            values = selection.values;
            if (selectedSetting.id === "staff-role") {
              const role = await guild.roles.fetch(values[0] ?? "").catch(() => null);
              const issue = validateStaffRoleSelection(role ? { id: role.id, managed: role.managed } : null, guild.roles.everyone.id);
              if (issue) {
                await selection.update({ embeds: [errorEmbed("Invalid staff role", issue === "everyone" ? "@everyone cannot be used as the staff role." : issue === "managed" ? "Managed integration roles cannot be selected." : "That role no longer exists.")], components: [] });
                return;
              }
            }
          } else if (selection.isChannelSelectMenu()) {
            values = selection.values;
            const channel = await guild.channels.fetch(values[0] ?? "").catch(() => null);
            if (!channel) {
              await selection.update({ embeds: [errorEmbed("Invalid channel", "That channel is no longer available.")], components: [] });
              return;
            }
          }
          saveSetting(ctx.guildId!, selectedSetting.id, values);
          await selection.update({ embeds: [successEmbed("Setting saved", selectedSetting.label + " updated successfully.")], components: [] });
          await sent.edit({ embeds: [setupEmbed(ctx.guildId!)], components: settingButtons() }).catch(() => undefined);
        });
        selectionCollector.on("end", async (_collected, reason) => {
          if (reason === "time") await selectionMessage.edit({ components: [] }).catch(() => undefined);
        });
        return;
      }
    });
    collector.on("end", () => {
      void sent.edit({ components: [] }).catch(() => undefined);
    });
  },
};
