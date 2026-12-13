import { env } from "../../config/runtime";
import { getGuildSettings, updateGuildConfig } from "../../database/repositories/guild-settings";
import { DEFAULT_FILTER_SETTINGS, readFilterSettings, updateFilterSetting, type AutomodFilterId, type AutomodFilterSettings } from "./settings";
export const MAX_BLOCKED_TERMS = 500;
export const MAX_BLOCKED_TERM_LENGTH = 40;
export type WhitelistKind = "channel" | "role" | "user" | "domain";
export type WhitelistEntry = { kind: WhitelistKind; value: string };
export type ChangeResult = "ok" | "exists" | "missing" | "full" | "invalid";
type Config = Record<string, unknown>;
function readConfig(guildId: string, config?: Config): Config { return config ?? getGuildSettings(guildId).config; }
export function getFilterSettings(guildId: string, config?: Config): AutomodFilterSettings {
  return readFilterSettings(readConfig(guildId, config).automodFilterSettings);
}
export function saveFilterSettings(guildId: string, settings: AutomodFilterSettings): void {
  updateGuildConfig(guildId, { automodFilterSettings: readFilterSettings(settings), automodFilterMode: true });
}
export function setFilterEnabled(guildId: string, id: AutomodFilterId, enabled: boolean): AutomodFilterSettings {
  const next = updateFilterSetting(getFilterSettings(guildId), id, { enabled });
  saveFilterSettings(guildId, next); return next;
}
export function usesFilterMode(config: Config): boolean { return config.automodFilterMode === true; }
export function isPremiumGuild(guildId: string): boolean {
  return (env.PREMIUM_GUILD_IDS ?? "").split(",").map(value => value.trim()).filter(Boolean).includes(guildId);
}
export function imageModerationAvailable(guildId: string): boolean { return isPremiumGuild(guildId) && Boolean(env.OPENAI_API_KEY); }
export function getBlockedTerms(guildId: string, config?: Config): string[] {
  const value = readConfig(guildId, config).blockedTerms;
  return Array.isArray(value) ? [...new Set(value.filter((item): item is string => typeof item === "string").map(item => item.trim()).filter(Boolean))].slice(0, MAX_BLOCKED_TERMS) : [];
}
export function addBlockedTerms(guildId: string, terms: string[]): { added: string[]; skipped: string[] } {
  const current = getBlockedTerms(guildId), next = [...current], added: string[] = [], skipped: string[] = [];
  for (const raw of terms) {
    const term = raw.trim().toLowerCase();
    if (!term || term.length > MAX_BLOCKED_TERM_LENGTH || /[\u0000-\u001f]/u.test(term) || next.includes(term) || next.length >= MAX_BLOCKED_TERMS) { skipped.push(raw); continue; }
    next.push(term); added.push(term);
  }
  updateGuildConfig(guildId, { blockedTerms: next }); return { added, skipped };
}
export function removeBlockedTerm(guildId: string, term: string): boolean {
  const current = getBlockedTerms(guildId), next = current.filter(item => item !== term.trim().toLowerCase());
  if (next.length === current.length) return false;
  updateGuildConfig(guildId, { blockedTerms: next }); return true;
}
export function resetBlockedTerms(guildId: string): void { updateGuildConfig(guildId, { blockedTerms: [] }); }
export function normalizeWhitelistTarget(kind: WhitelistKind, raw: string): string | null {
  const value = raw.trim();
  if (kind === "domain") {
    const domain = value.toLowerCase().replace(/^https?:\/\//u, "").replace(/\/$/u, "");
    return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/u.test(domain) ? domain : null;
  }
  return value.match(/^(?:<#|<@&|<@!?)?(\d{17,20})>?$/u)?.[1] ?? null;
}
export function readWhitelist(guildId: string, config?: Config): WhitelistEntry[] {
  const value = readConfig(guildId, config).automodWhitelist;
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is WhitelistEntry => Boolean(entry && typeof entry === "object" &&
    ["channel", "role", "user", "domain"].includes(String((entry as WhitelistEntry).kind)) &&
    typeof (entry as WhitelistEntry).value === "string")).slice(0, 500);
}
export function changeWhitelist(guildId: string, kind: WhitelistKind, value: string, action: "add" | "remove"): ChangeResult {
  const current = readWhitelist(guildId), exists = current.some(entry => entry.kind === kind && entry.value === value);
  if (action === "add") {
    if (exists) return "exists";
    if (current.length >= 500) return "full";
    updateGuildConfig(guildId, { automodWhitelist: [...current, { kind, value }] }); return "ok";
  }
  if (!exists) return "missing";
  updateGuildConfig(guildId, { automodWhitelist: current.filter(entry => !(entry.kind === kind && entry.value === value)) }); return "ok";
}
export function resetAutomodConfig(guildId: string): void {
  updateGuildConfig(guildId, { automodFilterSettings: DEFAULT_FILTER_SETTINGS, automodFilterMode: false, automodWhitelist: [], blockedTerms: [], automodLogChannelId: null });
}
export function allowedDomain(guildId: string, host: string, config?: Config): boolean {
  return readWhitelist(guildId, config).some(entry => entry.kind === "domain" && (host === entry.value || host.endsWith("." + entry.value)));
}
export function isWhitelisted(guildId: string, userId: string, channelId: string, roleIds: readonly string[], config?: Config): boolean {
  return readWhitelist(guildId, config).some(entry =>
    (entry.kind === "user" && entry.value === userId) ||
    (entry.kind === "channel" && entry.value === channelId) ||
    (entry.kind === "role" && roleIds.includes(entry.value)));
}
