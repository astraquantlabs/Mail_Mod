import { EmbedBuilder } from "discord.js";

export const GREEN_ARROW_DOWN = "🟢⬇️";
export const EMBED_COLORS = {
  success: 0x2ecc71,
  error: 0xe74c3c,
  warning: 0xf1c40f,
  info: 0x3498db,
} as const;

const BRAND = "Programming Bot";
const FOOTER = "Open-source Discord utility";

function base(color: number): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(color)
    .setAuthor({ name: BRAND })
    .setFooter({ text: FOOTER })
    .setTimestamp();
}

function safeTitle(title: string): string {
  return title.trim().slice(0, 256) || BRAND;
}

function safeDescription(description?: string): string | undefined {
  if (!description) return undefined;
  return description.slice(0, 4096);
}

export function successEmbed(title: string, description?: string): EmbedBuilder {
  const embed = base(EMBED_COLORS.success).setTitle(safeTitle(title));
  const body = safeDescription(description);
  if (body) embed.setDescription(body);
  return embed;
}

export function errorEmbed(title: string, description?: string): EmbedBuilder {
  const embed = base(EMBED_COLORS.error).setTitle(safeTitle(title));
  const body = safeDescription(description);
  if (body) embed.setDescription(body);
  return embed;
}

export function warnEmbed(title: string, description?: string): EmbedBuilder {
  const embed = base(EMBED_COLORS.warning).setTitle(safeTitle(title));
  const body = safeDescription(description);
  if (body) embed.setDescription(body);
  return embed;
}

export function infoEmbed(title: string, description?: string): EmbedBuilder {
  const embed = base(EMBED_COLORS.info).setTitle(safeTitle(title));
  const body = safeDescription(description);
  if (body) embed.setDescription(body);
  return embed;
}

/** Compatibility response for handlers that still return plain text. */
export function responseEmbed(description: string): EmbedBuilder {
  const body = description.trim().slice(0, 4096) || "No additional information.";
  const firstLine = body.split("\n", 1)[0] ?? "";
  const title = firstLine.length > 0 && firstLine.length <= 72 && !/^\d+[.)]/u.test(firstLine)
    ? firstLine
    : "Command result";

  if (/^(invalid|unknown|could not|couldn't|cannot|can't|not found|not enough|you do not|you need|you and the bot|you opted out|provide |choose |mention |use this |server unavailable|purge failed|member not found|this channel .* cannot)/iu.test(firstLine)) {
    return errorEmbed(title, body);
  }
  if (/^(please wait|.*cooldown|that .* opted out|role hierarchy|my role must|your .* full|.*maximum level)/iu.test(firstLine)) {
    return warnEmbed(title, body);
  }
  if (/^(deleted |slowmode set|channel (locked|unlocked)|unbanned |warning sent|member timed out|snowball participation|upgrade purchased|collected |afk enabled|you earned)/iu.test(firstLine)) {
    return successEmbed(title, body);
  }
  return infoEmbed(title, body);
}
