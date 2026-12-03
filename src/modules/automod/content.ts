import { isIP } from 'node:net';

export type ContentFindingCategory =
  'profanity' | 'adult_link' | 'malicious_link' | 'shortened_link';

export interface ContentFinding {
  readonly category: ContentFindingCategory;
  readonly severity: number;
  readonly confidence: number;
  readonly reason: string;
}

export interface ReputationEntry {
  readonly domain: string;
  readonly category: 'adult_link' | 'malicious_link';
  readonly source: string;
  readonly expiresAt: string;
}

export interface ContentConfig {
  readonly profanityEnabled: boolean;
  readonly profanityTerms: readonly string[];
  readonly adultProtectionEnabled: boolean;
  readonly adultDomains: readonly string[];
  readonly maliciousLinkProtectionEnabled: boolean;
  readonly maliciousDomains: readonly string[];
  readonly shortenerProtectionEnabled: boolean;
  readonly shortenerDomains: readonly string[];
  readonly reputationEntries: readonly ReputationEntry[];
}

const MAX_MESSAGE_LENGTH = 8_000;
const MAX_TERMS = 10_000;
const MAX_DOMAINS = 50_000;
const MAX_REPUTATION_ENTRIES = 50_000;
function isInvisibleFormatting(character: string): boolean {
  const codePoint = character.codePointAt(0) ?? 0;
  return (
    codePoint === 0x00ad ||
    codePoint === 0x034f ||
    codePoint === 0x061c ||
    codePoint === 0x115f ||
    codePoint === 0x1160 ||
    (codePoint >= 0x17b4 && codePoint <= 0x17b5) ||
    (codePoint >= 0x180b && codePoint <= 0x180f) ||
    (codePoint >= 0x200b && codePoint <= 0x200f) ||
    (codePoint >= 0x202a && codePoint <= 0x202e) ||
    (codePoint >= 0x2060 && codePoint <= 0x206f) ||
    codePoint === 0xfeff
  );
}

const LEET_MAP: Readonly<Record<string, string>> = Object.freeze({
  '4': 'a',
  '@': 'a',
  '3': 'e',
  '1': 'i',
  '!': 'i',
  '0': 'o',
  '5': 's',
  $: 's',
  '7': 't',
});

export function normalizeForModeration(input: string): string {
  let output = '';
  for (const character of input.normalize('NFKC').toLowerCase()) {
    if (isInvisibleFormatting(character)) continue;
    const mapped = LEET_MAP[character] ?? character;
    if (/^[\p{L}\p{N}]$/u.test(mapped)) output += mapped;
  }
  return output;
}

function containsConfiguredTerm(normalizedMessage: string, rawTerm: string): boolean {
  const term = normalizeForModeration(rawTerm);
  if ([...term].length < 4 || [...term].length > 128) return false;
  if (normalizedMessage.includes(term)) return true;

  // Permit one omitted character after punctuation/spacing normalization.
  // This is deliberately narrower than edit-distance matching.
  const characters = [...term];
  for (let index = 0; index < characters.length; index += 1) {
    const variant = characters.filter((_, candidate) => candidate !== index).join('');
    if (variant.length >= 3 && normalizedMessage.includes(variant)) return true;
  }
  return false;
}

function validPublicHostname(hostname: string): boolean {
  if (!hostname || hostname.includes('%') || isIP(hostname) !== 0) return false;
  if (
    !hostname.includes('.') ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local')
  )
    return false;

  return hostname
    .split('.')
    .every(
      (label) =>
        label.length > 0 && label.length <= 63 && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label),
    );
}

function extractHosts(content: string): string[] {
  const hosts = new Set<string>();
  for (const rawToken of content.split(/\s+/u)) {
    let candidate = rawToken.replace(/^[([<{'"\u0060]+/u, '').replace(/[)\]}>,'"!?;:.]+$/u, '');
    if (!candidate) continue;
    if (!/^[a-z][a-z\d+.-]*:\/\//iu.test(candidate)) {
      if (!candidate.toLowerCase().startsWith('www.')) continue;
      candidate = `https://${candidate}`;
    }

    try {
      const parsed = new URL(candidate);
      if (
        (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
        parsed.username ||
        parsed.password
      )
        continue;
      const hostname = parsed.hostname
        .toLowerCase()
        .replace(/\.$/u, '')
        .replace(/^www\./u, '');
      if (validPublicHostname(hostname)) hosts.add(hostname);
    } catch {
      // Malformed URLs are not confirmed reputation matches.
    }
  }
  return [...hosts];
}

function normalizeDomain(domain: string): string | undefined {
  const normalized = domain.trim().toLowerCase().replace(/\.$/u, '');
  if (!validPublicHostname(normalized)) return undefined;
  return normalized;
}

function matchesDomain(host: string, configuredDomains: readonly string[]): boolean {
  return configuredDomains.some((entry) => {
    const domain = normalizeDomain(entry);
    return domain !== undefined && (host === domain || host.endsWith(`.${domain}`));
  });
}

function matchesReputation(
  host: string,
  entries: readonly ReputationEntry[],
  category: 'adult_link' | 'malicious_link',
  now: Date,
): boolean {
  return entries.some((entry) => {
    if (entry.category !== category || !entry.source.trim()) return false;
    const expiry = Date.parse(entry.expiresAt);
    if (!Number.isFinite(expiry) || expiry <= now.getTime()) return false;
    const domain = normalizeDomain(entry.domain);
    return domain !== undefined && (host === domain || host.endsWith(`.${domain}`));
  });
}

function validateBounds(config: ContentConfig): void {
  if (
    config.profanityTerms.length > MAX_TERMS ||
    config.adultDomains.length > MAX_DOMAINS ||
    config.maliciousDomains.length > MAX_DOMAINS ||
    config.shortenerDomains.length > MAX_DOMAINS ||
    config.reputationEntries.length > MAX_REPUTATION_ENTRIES
  ) {
    throw new RangeError('AutoMod content configuration exceeds supported bounds');
  }
}

export function detectContent(
  config: ContentConfig,
  content: string,
  now: Date = new Date(),
): ContentFinding[] {
  if (content.length > MAX_MESSAGE_LENGTH) {
    throw new RangeError('AutoMod message exceeds the supported length');
  }
  validateBounds(config);

  const findings: ContentFinding[] = [];
  if (config.profanityEnabled) {
    const normalized = normalizeForModeration(content);
    if (config.profanityTerms.some((term) => containsConfiguredTerm(normalized, term))) {
      findings.push({
        category: 'profanity',
        severity: 35,
        confidence: 82,
        reason: 'Message matched a configured normalized language lexicon entry',
      });
    }
  }

  for (const host of extractHosts(content)) {
    if (config.shortenerProtectionEnabled && matchesDomain(host, config.shortenerDomains)) {
      findings.push({
        category: 'shortened_link',
        severity: 20,
        confidence: 55,
        reason: 'URL host matched a configured shortener; destination inspection is required',
      });
    }
    if (
      config.adultProtectionEnabled &&
      (matchesDomain(host, config.adultDomains) ||
        matchesReputation(host, config.reputationEntries, 'adult_link', now))
    ) {
      findings.push({
        category: 'adult_link',
        severity: 60,
        confidence: 90,
        reason: 'URL host matched the configured adult-domain reputation data',
      });
    }
    if (
      config.maliciousLinkProtectionEnabled &&
      (matchesDomain(host, config.maliciousDomains) ||
        matchesReputation(host, config.reputationEntries, 'malicious_link', now))
    ) {
      findings.push({
        category: 'malicious_link',
        severity: 80,
        confidence: 95,
        reason: 'URL host matched the configured malicious-domain reputation data',
      });
    }
  }

  return findings;
}
