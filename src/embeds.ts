import { EmbedBuilder } from "discord.js";

export const GREEN_ARROW_DOWN = "🟢⬇️";
export const EMBED_COLORS = {
  success: 0x2ecc71,
  error: 0xe74c3c,
  warning: 0xf1c40f,
  info: 0x3498db,
} as const;

const FOOTER = "Programming Bot • Open-source Discord utility";

function base(color: number): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(color)
    .setFooter({ text: FOOTER })
    .setTimestamp();
}

export function successEmbed(title: string, description?: string): EmbedBuilder {
  const embed = base(EMBED_COLORS.success).setTitle(title);
  if (description) embed.setDescription(description);
  return embed;
}

export function errorEmbed(title: string, description?: string): EmbedBuilder {
  const embed = base(EMBED_COLORS.error).setTitle(title);
  if (description) embed.setDescription(description);
  return embed;
}

export function warnEmbed(title: string, description?: string): EmbedBuilder {
  const embed = base(EMBED_COLORS.warning).setTitle(title);
  if (description) embed.setDescription(description);
  return embed;
}

export function infoEmbed(title: string, description?: string): EmbedBuilder {
  const embed = base(EMBED_COLORS.info).setTitle(title);
  if (description) embed.setDescription(description);
  return embed;
}

export function responseEmbed(description: string): EmbedBuilder {
  return infoEmbed("Programming Bot", description.slice(0, 4096));
}
