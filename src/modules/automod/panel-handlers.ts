import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType, Events,
  ModalBuilder, TextInputBuilder, TextInputStyle, type Client, type Message,
} from "discord.js";
import type { CommandContext } from "../../core/command-types";
import { hasAccess } from "../../core/permission-guard";
import { errorEmbed, successEmbed } from "../../embeds";
import { logger } from "../../core/logger";
import { AUTOMOD_FILTERS, updateFilterSetting, type AutomodFilterId } from "./settings";
import { getFilterSettings, imageModerationAvailable, saveFilterSettings } from "./filter-config";
import { buildSetupAutomodPanel, buildMasterSettingsPanel, parseFilterModalInput } from "./panels";
import { formatMuteDuration } from "./duration";

const registeredClients = new WeakSet<Client>();
function authorized(member: Parameters<typeof hasAccess>[1], userId: string, ownerId: string): boolean {
  return userId === ownerId && hasAccess("admin", member);
}
export async function openSetupAutomodPanel(ctx: CommandContext): Promise<void> {
  if (!ctx.guildId || !ctx.member) return;
  const guildId = ctx.guildId, initial = buildSetupAutomodPanel(getFilterSettings(guildId));
  const sent = await ctx.replyEmbed(initial.embed, initial.components) as Message;
  const collector = sent.createMessageComponentCollector({ componentType: ComponentType.StringSelect, time: 180_000 });
  collector.on("collect", async interaction => {
    if (!interaction.isStringSelectMenu() || interaction.customId !== "automod:setup-toggle") return;
    try {
      const member = interaction.guild ? await interaction.guild.members.fetch(interaction.user.id).catch(() => null) : null;
      if (!authorized(member, interaction.user.id, ctx.userId)) {
        await interaction.reply({ embeds: [errorEmbed("Not authorized", "Only the administrator who opened this panel can use it.")], ephemeral: true }); return;
      }
      let settings = getFilterSettings(guildId);
      const blocked: string[] = [];
      for (const value of interaction.values) {
        const filter = AUTOMOD_FILTERS.find(item => item.id === value);
        if (!filter) continue;
        const enabling = !settings[filter.id].enabled;
        if (filter.id === "image_moderation" && enabling && !imageModerationAvailable(guildId)) { blocked.push(filter.label); continue; }
        settings = updateFilterSetting(settings, filter.id, { enabled: enabling });
      }
      saveFilterSettings(guildId, settings);
      const panel = buildSetupAutomodPanel(settings);
      await interaction.update({ embeds: [panel.embed], components: panel.components });
      if (blocked.length) await interaction.followUp({ embeds: [errorEmbed("Premium feature", "Image Moderation requires a guild ID in PREMIUM_GUILD_IDS and OPENAI_API_KEY.")], ephemeral: true });
    } catch (error) {
      logger.error({ err: error, guildId }, "Automod setup panel interaction failed");
      const payload = { embeds: [errorEmbed("Panel error", "The setting could not be saved. Please try again.")], ephemeral: true };
      if (interaction.deferred || interaction.replied) await interaction.followUp(payload).catch(() => undefined);
      else await interaction.reply(payload).catch(() => undefined);
    }
  });
  collector.on("end", () => { const panel = buildSetupAutomodPanel(getFilterSettings(guildId)); panel.components[0]?.components[0]?.setDisabled(true); void sent.edit({ components: panel.components }).catch(() => undefined); });
}
export async function openMasterSettingsPanel(ctx: CommandContext): Promise<void> {
  if (!ctx.guildId || !ctx.member) return;
  registerAutomodPanelHandlers(ctx.client);
  const guildId = ctx.guildId, initial = buildMasterSettingsPanel(getFilterSettings(guildId));
  const sent = await ctx.replyEmbed(initial.embed, initial.components) as Message;
  const collector = sent.createMessageComponentCollector({ componentType: ComponentType.StringSelect, time: 180_000 });
  collector.on("collect", async interaction => {
    if (!interaction.isStringSelectMenu() || interaction.customId !== "automod:settings-select") return;
    try {
      const member = interaction.guild ? await interaction.guild.members.fetch(interaction.user.id).catch(() => null) : null;
      if (!authorized(member, interaction.user.id, ctx.userId)) { await interaction.reply({ embeds: [errorEmbed("Not authorized", "Only the administrator who opened this panel can use it.")], ephemeral: true }); return; }
      const filter = AUTOMOD_FILTERS.find(item => item.id === interaction.values[0]);
      if (!filter) { await interaction.reply({ embeds: [errorEmbed("Invalid filter", "Select a valid filter.")], ephemeral: true }); return; }
      const current = getFilterSettings(guildId)[filter.id];
      const modal = new ModalBuilder().setCustomId("automod:filter-modal:" + filter.id + ":" + ctx.userId).setTitle(("Settings for " + filter.label).slice(0, 45));
      modal.addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId("punishment").setLabel("Punishment: mute, kick, ban, auto mute").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(20).setValue(current.punishment)),
        new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId("heat").setLabel("Heat Value (0–100)").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(8).setValue(String(current.heat))),
        new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId("duration").setLabel("Mute Duration (e.g. 10m)").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(12).setValue(formatMuteDuration(current.durationMinutes))),
      );
      await interaction.showModal(modal);
    } catch (error) {
      logger.error({ err: error, guildId }, "Automod settings modal could not be opened");
      if (!interaction.replied && !interaction.deferred) await interaction.reply({ embeds: [errorEmbed("Modal error", "Could not open filter settings.")], ephemeral: true }).catch(() => undefined);
    }
  });
  collector.on("end", () => { const panel = buildMasterSettingsPanel(getFilterSettings(guildId)); panel.components[0]?.components[0]?.setDisabled(true); void sent.edit({ components: panel.components }).catch(() => undefined); });
}
export function registerAutomodPanelHandlers(client: Client): void {
  if (registeredClients.has(client)) return;
  registeredClients.add(client);
  client.on(Events.InteractionCreate, interaction => {
    if (!interaction.isModalSubmit() || !interaction.customId.startsWith("automod:filter-modal:")) return;
    void (async () => {
      const [, , filterId, ownerId] = interaction.customId.split(":");
      const filter = AUTOMOD_FILTERS.find(item => item.id === filterId);
      if (!filter || !ownerId || !interaction.guildId) { await interaction.reply({ embeds: [errorEmbed("Invalid modal", "This form is no longer valid.")], ephemeral: true }); return; }
      const member = interaction.guild ? await interaction.guild.members.fetch(interaction.user.id).catch(() => null) : null;
      if (!authorized(member, interaction.user.id, ownerId)) { await interaction.reply({ embeds: [errorEmbed("Not authorized", "Only the administrator who opened this form can submit it.")], ephemeral: true }); return; }
      const parsed = parseFilterModalInput({ punishment: interaction.fields.getTextInputValue("punishment"), heat: interaction.fields.getTextInputValue("heat"), duration: interaction.fields.getTextInputValue("duration") });
      if (!parsed.ok) { await interaction.reply({ embeds: [errorEmbed("Invalid filter settings", parsed.error)], ephemeral: true }); return; }
      try {
        const next = updateFilterSetting(getFilterSettings(interaction.guildId), filter.id as AutomodFilterId, parsed.value);
        saveFilterSettings(interaction.guildId, next);
        await interaction.reply({ embeds: [successEmbed("Filter settings saved", filter.label + " settings were updated.")], ephemeral: true });
        const sourceMessage = (interaction as unknown as { message?: Message }).message;
        if (sourceMessage) {
          const refreshed = buildMasterSettingsPanel(next);
          await sourceMessage.edit({ embeds: [refreshed.embed], components: refreshed.components }).catch(error =>
            logger.warn({ err: error, guildId: interaction.guildId }, "Could not refresh automod master settings panel"));
        }
      } catch (error) {
        logger.error({ err: error, guildId: interaction.guildId, filterId }, "Automod filter settings save failed");
        await interaction.reply({ embeds: [errorEmbed("Save failed", "Could not save these settings.")], ephemeral: true }).catch(() => undefined);
      }
    })().catch(error => logger.error({ err: error }, "Automod modal handler failed"));
  });
}
