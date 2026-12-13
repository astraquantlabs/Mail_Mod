import { ActionRowBuilder, EmbedBuilder, StringSelectMenuBuilder } from "discord.js";
import { AUTOMOD_FILTERS, type AutomodFilterSettings, type AutomodPunishmentType } from "./settings";
import { parseMuteDuration } from "./duration";
export type AutomodPanel = { embed: EmbedBuilder; components: ActionRowBuilder<StringSelectMenuBuilder>[] };
export function buildSetupAutomodPanel(settings: AutomodFilterSettings): AutomodPanel {
  const description = [
    "Configure automated filters to protect your server from spam and abuse.",
    "",
    ...AUTOMOD_FILTERS.map(filter => (settings[filter.id].enabled ? "🟢" : "⚪") + " » " + filter.label),
    "",
    "Select filters from the menu below to toggle them.",
    "Image Moderation is only available for premium servers.",
  ].join("\n");
  const embed = new EmbedBuilder().setColor(0x3498db).setTitle("Setup Automod").setDescription(description);
  const menu = new StringSelectMenuBuilder().setCustomId("automod:setup-toggle").setPlaceholder("Select filters to toggle")
    .setMinValues(1).setMaxValues(14).addOptions(AUTOMOD_FILTERS.map(filter => ({
      label: filter.label, description: filter.description.slice(0, 100), value: filter.id,
      emoji: settings[filter.id].enabled ? "🟢" : "⚪",
    })));
  return { embed, components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)] };
}
export function buildMasterSettingsPanel(settings: AutomodFilterSettings): AutomodPanel {
  const names: Record<AutomodPunishmentType, string> = { mute: "Mute", kick: "Kick", ban: "Ban", auto_mute: "Auto Mute" };
  const description = [
    "Configure punishment actions and heat thresholds for automated filters.",
    "",
    ...AUTOMOD_FILTERS.map(filter => {
      const setting = settings[filter.id];
      return (setting.enabled ? "🟢 " : "⚪ ") + filter.label + " » " + names[setting.punishment] + " • Heat: " + setting.heat + (setting.heat === 100 ? " (Max)" : "");
    }),
    "",
    "Format: Filter » Punishment • Heat. Select a filter from the menu below to configure its settings.",
  ].join("\n");
  const embed = new EmbedBuilder().setColor(0x3498db).setTitle("Automod Master Settings").setDescription(description);
  const menu = new StringSelectMenuBuilder().setCustomId("automod:settings-select").setPlaceholder("Select a filter")
    .setMinValues(1).setMaxValues(1).addOptions(AUTOMOD_FILTERS.map(filter => ({ label: filter.label, value: filter.id, description: filter.description.slice(0, 100) })));
  return { embed, components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)] };
}
export type FilterModalInput = { punishment: string; heat: string; duration: string };
export type FilterModalResult = { ok: true; value: { punishment: AutomodPunishmentType; heat: number; durationMinutes: number } } | { ok: false; error: string };
export function parseFilterModalInput(input: FilterModalInput): FilterModalResult {
  const rawPunishment = input.punishment.trim().toLowerCase().replace(/[\s-]+/gu, "_");
  if (!["mute", "kick", "ban", "auto_mute"].includes(rawPunishment)) return { ok: false, error: "Punishment must be Mute, Kick, Ban, or Auto Mute." };
  const heat = Number(input.heat);
  if (!input.heat.trim() || !Number.isFinite(heat) || heat <= 0 || heat > 100) return { ok: false, error: "Heat must be a number greater than 0 and no greater than 100." };
  let durationMinutes = 5;
  if (rawPunishment === "mute") {
    const parsed = parseMuteDuration(input.duration);
    if (parsed === null) return { ok: false, error: "Mute duration is required. Use a value such as 10m, 1h, or 1d (maximum 28 days)." };
    durationMinutes = parsed;
  }
  return { ok: true, value: { punishment: rawPunishment as AutomodPunishmentType, heat, durationMinutes } };
}
