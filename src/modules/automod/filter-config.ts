export type AutomodFilterId =
  | "anti_spam" | "anti_caps" | "anti_link" | "anti_invites"
  | "anti_mass_mention" | "anti_emoji_spam" | "anti_nsfw_link"
  | "anti_attachment_spam" | "anti_zalgo_spam" | "similar_message_spam"
  | "character_limit_spam" | "newline_spam" | "blacklist_word" | "image_moderation";

export type FilterPunishment = "mute" | "kick" | "ban" | "auto_mute";

export type AutomodFilterConfig = {
  enabled: boolean;
  threshold: number;
  heat: number;
  punishment: FilterPunishment;
  muteDurationMinutes: number;
  premiumOnly: boolean;
};

type FilterDefinition = {
  id: AutomodFilterId;
  label: string;
  description: string;
  threshold: number;
  premiumOnly?: boolean;
};

export const FILTER_DEFINITIONS: readonly FilterDefinition[] = Object.freeze([
  { id: "anti_spam", label: "Anti spam", description: "Rapid message bursts", threshold: 15 },
  { id: "anti_caps", label: "Anti caps", description: "Minimum uppercase ratio", threshold: 0.12 },
  { id: "anti_link", label: "Anti link", description: "Unauthorized links and domains", threshold: 100 },
  { id: "anti_invites", label: "Anti invites", description: "Discord invite links", threshold: 100 },
  { id: "anti_mass_mention", label: "Anti mass mention", description: "Excessive user or role mentions", threshold: 20 },
  { id: "anti_emoji_spam", label: "Anti emoji spam", description: "Excessive Unicode or custom emoji", threshold: 12 },
  { id: "anti_nsfw_link", label: "Anti NSFW link", description: "NSFW links and configured keywords", threshold: 100 },
  { id: "anti_attachment_spam", label: "Anti attachment spam", description: "Excessive attachments per message", threshold: 20 },
  { id: "anti_zalgo_spam", label: "Anti zalgo spam", description: "Excessive combining marks", threshold: 1.5 },
  { id: "similar_message_spam", label: "Similar message spam", description: "Repeated or near-identical messages", threshold: 22 },
  { id: "character_limit_spam", label: "Character limit spam", description: "Messages exceeding the configured character ratio", threshold: 0.08 },
  { id: "newline_spam", label: "Newline spam", description: "Excessive newlines", threshold: 5 },
  { id: "blacklist_word", label: "Blacklist word", description: "Configured blocked words and phrases", threshold: 100 },
  { id: "image_moderation", label: "Image moderation", description: "NSFW or scam image review", threshold: 100, premiumOnly: true },
]);

function makeDefaultConfig(): Record<AutomodFilterId, AutomodFilterConfig> {
  return Object.fromEntries(FILTER_DEFINITIONS.map(definition => [definition.id, {
    enabled: false,
    threshold: definition.threshold,
    heat: 100,
    punishment: "auto_mute" as const,
    muteDurationMinutes: 5,
    premiumOnly: definition.premiumOnly === true,
  }])) as Record<AutomodFilterId, AutomodFilterConfig>;
}

export const DEFAULT_FILTER_CONFIG: Readonly<Record<AutomodFilterId, AutomodFilterConfig>> =
  Object.freeze(makeDefaultConfig());

const PUNISHMENTS = new Set<FilterPunishment>(["mute", "kick", "ban", "auto_mute"]);
const DEFINITION_BY_ID = new Map(FILTER_DEFINITIONS.map(definition => [definition.id, definition]));

export function readFilterConfig(value: unknown): Record<AutomodFilterId, AutomodFilterConfig> {
  const raw = value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  const result = makeDefaultConfig();

  for (const definition of FILTER_DEFINITIONS) {
    const candidate = raw[definition.id];
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) continue;
    const item = candidate as Record<string, unknown>;
    const current = result[definition.id];

    if (typeof item.enabled === "boolean") current.enabled = item.enabled;
    if (typeof item.threshold === "number" && Number.isFinite(item.threshold) && item.threshold > 0) {
      current.threshold = item.threshold;
    }
    if (typeof item.heat === "number" && Number.isFinite(item.heat)) {
      current.heat = Math.max(0, Math.min(100, Math.round(item.heat)));
    }
    if (typeof item.punishment === "string" && PUNISHMENTS.has(item.punishment as FilterPunishment)) {
      current.punishment = item.punishment as FilterPunishment;
    }
    if (typeof item.muteDurationMinutes === "number" && Number.isInteger(item.muteDurationMinutes)) {
      current.muteDurationMinutes = Math.max(1, Math.min(40320, item.muteDurationMinutes));
    }
    current.premiumOnly = definition.premiumOnly === true;
  }

  return result;
}

export function getFilterDefinition(id: AutomodFilterId): FilterDefinition {
  const definition = DEFINITION_BY_ID.get(id);
  if (!definition) throw new Error("Unknown automod filter: " + id);
  return definition;
}
