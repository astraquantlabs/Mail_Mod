export const AUTOMOD_FILTERS = [
  { id: "anti_spam", label: "Anti-Spam", description: "Detect rapid message bursts and repeated messages.", defaultHeat: 15 },
  { id: "anti_caps", label: "Anti-Caps", description: "Detect excessive capital letters.", defaultHeat: 0.12 },
  { id: "anti_links", label: "Anti-Links", description: "Review suspicious or disallowed external links.", defaultHeat: 100 },
  { id: "anti_invites", label: "Anti-Invites", description: "Block Discord invite links.", defaultHeat: 100 },
  { id: "mass_mentions", label: "Mass Mentions", description: "Detect excessive user, role, and everyone mentions.", defaultHeat: 20 },
  { id: "emoji_spam", label: "Emoji Spam", description: "Detect excessive emoji density.", defaultHeat: 12 },
  { id: "nsfw_links", label: "NSFW Links", description: "Block links to configured adult-content domains.", defaultHeat: 100 },
  { id: "attachment_spam", label: "Attachment Spam", description: "Detect excessive attachments and risky executable files.", defaultHeat: 20 },
  { id: "zalgo_spam", label: "Zalgo Spam", description: "Detect disruptive combining marks and invisible characters.", defaultHeat: 1.5 },
  { id: "similar_messages", label: "Similar Messages", description: "Detect duplicate and near-duplicate messages.", defaultHeat: 22 },
  { id: "character_limit", label: "Character Limit", description: "Detect messages that exceed the configured character threshold.", defaultHeat: 0.08 },
  { id: "newline_spam", label: "Newline Spam", description: "Detect messages containing excessive newlines.", defaultHeat: 5 },
  { id: "blacklist_words", label: "Blacklist Words", description: "Match server-configured blocked words with evasion normalization.", defaultHeat: 100 },
  { id: "image_moderation", label: "Image Moderation", description: "Optional premium image moderation provider.", defaultHeat: 100 },
] as const;

export type AutomodFilterId = typeof AUTOMOD_FILTERS[number]["id"];
export function usesFilterMode(config: Record<string, unknown>): boolean { return config.automodFilterMode === true; }
export type AutomodPunishmentType = "mute" | "kick" | "ban" | "auto_mute";
export type AutomodFilterSetting = {
  enabled: boolean;
  heat: number;
  punishment: AutomodPunishmentType;
  durationMinutes: number;
};
export type AutomodFilterSettings = Record<AutomodFilterId, AutomodFilterSetting>;

export const AUTO_MUTE_ESCALATION_MINUTES = [5, 15, 60, 360, 1440] as const;

export const DEFAULT_FILTER_SETTINGS: Readonly<AutomodFilterSettings> = Object.freeze(
  Object.fromEntries(AUTOMOD_FILTERS.map((filter) => [filter.id, Object.freeze({
    enabled: false,
    heat: filter.defaultHeat,
    punishment: "auto_mute" as const,
    durationMinutes: 5,
  })])) as AutomodFilterSettings,
);

const FILTER_IDS = new Set<string>(AUTOMOD_FILTERS.map((filter) => filter.id));
const PUNISHMENTS = new Set<AutomodPunishmentType>(["mute", "kick", "ban", "auto_mute"]);

export function readFilterSettings(value: unknown): AutomodFilterSettings {
  const raw = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const result = {} as AutomodFilterSettings;
  for (const filter of AUTOMOD_FILTERS) {
    const candidate = raw[filter.id] && typeof raw[filter.id] === "object"
      ? raw[filter.id] as Record<string, unknown>
      : {};
    const heat = candidate.heat;
    const punishment = candidate.punishment;
    const duration = candidate.durationMinutes;
    const valid = (candidate.enabled === undefined || typeof candidate.enabled === "boolean")
      && (heat === undefined || (typeof heat === "number" && Number.isFinite(heat) && heat > 0 && heat <= 100))
      && (punishment === undefined || (typeof punishment === "string" && PUNISHMENTS.has(punishment as AutomodPunishmentType)))
      && (duration === undefined || (Number.isInteger(duration) && Number(duration) >= 1 && Number(duration) <= 40320));
    result[filter.id] = valid
      ? {
          enabled: candidate.enabled === true,
          heat: typeof heat === "number" ? heat : filter.defaultHeat,
          punishment: typeof punishment === "string" ? punishment as AutomodPunishmentType : "auto_mute",
          durationMinutes: Number.isInteger(duration) ? Number(duration) : 5,
        }
      : { ...DEFAULT_FILTER_SETTINGS[filter.id] };
  }
  return result;
}

export function updateFilterSetting(
  current: Readonly<AutomodFilterSettings>,
  id: AutomodFilterId,
  patch: Partial<AutomodFilterSetting>,
): AutomodFilterSettings {
  const safe = readFilterSettings(current);
  const next = { ...safe[id], ...patch };
  return {
    ...safe,
    [id]: readFilterSettings({ [id]: next })[id],
  };
}

const RULE_FILTERS: Record<string, AutomodFilterId> = {
  message_burst: "anti_spam",
  duplicate_message: "anti_spam",
  cross_channel_duplicate: "similar_messages",
  similar_message: "similar_messages",
  excessive_caps: "anti_caps",
  brand_lookalike: "anti_links",
  url_credentials: "anti_links",
  ip_literal_url: "anti_links",
  punycode_domain: "anti_links",
  link_shortener: "anti_links",
  unencrypted_url: "anti_links",
  discord_invite: "anti_invites",
  mass_mentions: "mass_mentions",
  emoji_spam: "emoji_spam",
  dangerous_attachment: "attachment_spam",
  suspicious_script_attachment: "attachment_spam",
  attachment_spam: "attachment_spam",
  zalgo_text: "zalgo_spam",
  invisible_text: "zalgo_spam",
  blocked_term: "blacklist_words",
  nsfw_link: "nsfw_links",
  character_limit: "character_limit",
  newline_spam: "newline_spam",
  image_moderation: "image_moderation",
};

export function getFilterForRule(rule: string): AutomodFilterId | null {
  return RULE_FILTERS[rule] ?? null;
}

export function getAutoMuteDurationMinutes(strikeCount: number): number {
  const index = Math.max(0, Math.min(AUTO_MUTE_ESCALATION_MINUTES.length - 1, Math.floor(strikeCount) - 1));
  return AUTO_MUTE_ESCALATION_MINUTES[index] ?? AUTO_MUTE_ESCALATION_MINUTES[0];
}
