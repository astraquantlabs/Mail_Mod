import { type GuildMember, type Message } from "discord.js";
import { logger } from "../../core/logger";
import { env } from "../../config/runtime";
import { addHeat, clearGuildHeatState } from "./heat";
import { detectMessage } from "./detector";
import { extractUrls } from "./links";
import { detectAttachmentRisk } from "./attachments";
import { moderateWithOpenAI } from "./ai-moderation";
import { applyHeat, toFilterHits, type FilterHit } from "./filter-engine";
import { getFilterSettings, imageModerationAvailable, allowedDomain, getBlockedTerms } from "./filter-config";
import { enforcePunishment } from "./enforce";
import { sendAutomodLog, sendAutomodNotice } from "./log";
import type { GuildSettings } from "../../database/repositories/guild-settings";

const offences = new Map<string, { count: number; at: number }>();
const MAX_OFFENCES = 5_000;
const OFFENCE_COOLDOWN_MS = 24 * 60 * 60_000;
const NSFW_HOSTS = new Set(["pornhub.com", "xvideos.com", "xnxx.com", "redtube.com"]);
const NSFW_TERMS = /\b(?:nsfw|adult[- ]?content|explicit[- ]?content)\b/iu;
function recordOffence(guildId: string, userId: string, now = Date.now()): number {
  const key = guildId + ":" + userId, previous = offences.get(key);
  const count = previous && now - previous.at < OFFENCE_COOLDOWN_MS ? previous.count + 1 : 1;
  offences.set(key, { count, at: now });
  if (offences.size > MAX_OFFENCES) {
    for (const [entry, value] of offences) { if (now - value.at >= OFFENCE_COOLDOWN_MS) offences.delete(entry); if (offences.size <= MAX_OFFENCES) break; }
    while (offences.size > MAX_OFFENCES) offences.delete(offences.keys().next().value as string);
  }
  return count;
}
function extraHits(message: Message, settings: ReturnType<typeof getFilterSettings>, config: Record<string, unknown>, alreadyDetectedEmoji: boolean): FilterHit[] {
  const hits: FilterHit[] = [];
  const add = (filterId: FilterHit["filterId"], reason: string, rule: string, heat?: number) => {
    if (settings[filterId].enabled) hits.push({ filterId, reason, rule, heat: heat ?? settings[filterId].heat });
  };
  if (message.content.length > 1_800) add("character_limit", "Message exceeds the 1,800 character automod threshold.", "character_limit", settings.character_limit.heat * (message.content.length - 1_800));
  if ((message.content.match(/\n/gu) ?? []).length > 8) add("newline_spam", "Message contains too many line breaks.", "newline_spam");
  if (message.attachments.size > 3) add("attachment_spam", "Message contains more than three attachments.", "attachment_spam");
  const customEmojiCount = (message.content.match(/<a?:[A-Za-z0-9_]{2,32}:\\d{17,20}>/gu) ?? []).length;
  const unicodeEmojiCount = [...message.content.matchAll(/\\p{Extended_Pictographic}/gu)].length;
  if (!alreadyDetectedEmoji && customEmojiCount + unicodeEmojiCount > 14) add("emoji_spam", "Message contains too many Unicode and custom emojis.", "emoji_spam");
  const urls = extractUrls(message.content);
  if (settings.anti_links.enabled) {
    for (const raw of urls) {
      try {
        const url = new URL(raw.startsWith("www.") ? "https://" + raw : raw);
        if (!allowedDomain(message.guildId!, url.hostname.toLowerCase(), config)) {
          add("anti_links", "External link is not in the server's allowed-domain list.", "unauthorized_link"); break;
        }
      } catch { /* Malformed URLs are handled by the detector. */ }
    }
  }
  if (settings.nsfw_links.enabled && (urls.some(raw => {
    try { const host = new URL(raw.startsWith("www.") ? "https://" + raw : raw).hostname.toLowerCase(); return [...NSFW_HOSTS].some(domain => host === domain || host.endsWith("." + domain)); }
    catch { return false; }
  }) || NSFW_TERMS.test(message.content))) add("nsfw_links", "Potentially inappropriate link or keyword detected.", "nsfw_link");
  for (const attachment of message.attachments.values()) {
    const risk = detectAttachmentRisk(attachment.name ?? "");
    if (risk) add("attachment_spam", risk.reason, risk.rule);
  }
  return hits;
}
export async function evaluateFilterMode(message: Message, member: GuildMember, guildSettings: GuildSettings): Promise<void> {
  if (!message.guild || !message.guildId) return;
  const guildId = message.guildId, config = guildSettings.config;
  const settings = getFilterSettings(guildId, config);
  const detections = detectMessage({
    content: message.content, userId: message.author.id, guildId, channelId: message.channelId,
    mentionCount: message.mentions.users.size + message.mentions.roles.size + (message.mentions.everyone ? 10 : 0),
    config: { blockedTerms: getBlockedTerms(guildId, config) },
  });
  const hits = [...toFilterHits(detections, settings), ...extraHits(message, settings, config, detections.some(item => item.rule === "emoji_spam"))];
  const images = [...message.attachments.values()].filter(item => item.contentType?.startsWith("image/")).slice(0, 3);
  if (settings.image_moderation.enabled && images.length && imageModerationAvailable(guildId)) {
    try {
      const findings = await moderateWithOpenAI({ apiKey: env.OPENAI_API_KEY!, text: "", images, timeoutMs: 2_500 });
      if (findings.length) hits.push({ filterId: "image_moderation", heat: settings.image_moderation.heat, reason: findings[0]!.reason, rule: "image_moderation" });
    } catch (error) { logger.warn({ err: error, guildId }, "Image moderation provider failed; no punishment applied"); }
  }
  const scored = applyHeat(hits, message.content, settings);
  if (!scored.length) return;
  const deleted = await message.delete().then(() => true).catch(error => {
    logger.warn({ err: error, guildId, userId: message.author.id }, "Automod could not delete offending message"); return false;
  });
  if (!deleted) return;
  let action = "none", triggered: FilterHit | null = null, resultingHeat = 0;
  for (const hit of scored) {
    const result = addHeat(guildId, message.author.id, hit.heat);
    resultingHeat = result.heat;
    if (result.triggered) { triggered = hit; break; }
  }
  if (triggered) {
    const offenceCount = recordOffence(guildId, message.author.id);
    const result = await enforcePunishment(message.guild, member, settings[triggered.filterId], offenceCount, "Automod: " + triggered.reason);
    action = result.ok ? result.action : "failed (" + (result.reason ?? "unknown reason") + ")";
    if (!result.ok) logger.warn({ guildId, userId: message.author.id, filter: triggered.filterId, reason: result.reason }, "Automod punishment could not be applied");
    await sendAutomodLog(message, triggered.filterId, resultingHeat, action).catch(error => logger.warn({ err: error, guildId }, "Automod log failed"));
  }
  const label = triggered?.filterId.replace(/_/gu, " ") ?? scored[0]!.filterId.replace(/_/gu, " ");
  await sendAutomodNotice(message, triggered ? "Message removed by automod (" + label + "). Action: " + action + "." : "Message removed by automod (" + label + ").")
    .catch(error => logger.warn({ err: error, guildId }, "Automod notice failed"));
}
export function clearGuildHeat(guildId: string): void {
  clearGuildHeatState(guildId);
  for (const key of offences.keys()) if (key.startsWith(guildId + ":")) offences.delete(key);
}
