import { describe, expect, test } from "bun:test";
import { DEFAULT_FILTER_CONFIG, FILTER_DEFINITIONS, readFilterConfig } from "../src/modules/automod/filter-config";
import { advanceHeat, autoMuteDurationMs, createHeatState } from "../src/modules/automod/heat";

describe("Automod filter configuration", () => {
  test("defines exactly fourteen filters and disables every filter by default", () => {
    expect(FILTER_DEFINITIONS).toHaveLength(14);
    expect(Object.values(DEFAULT_FILTER_CONFIG).every(filter => !filter.enabled)).toBe(true);
  });

  test("preserves the requested thresholds and Auto Mute defaults", () => {
    expect(DEFAULT_FILTER_CONFIG.anti_spam.threshold).toBe(15);
    expect(DEFAULT_FILTER_CONFIG.anti_caps.threshold).toBe(0.12);
    expect(DEFAULT_FILTER_CONFIG.anti_link.threshold).toBe(100);
    expect(DEFAULT_FILTER_CONFIG.anti_invites.threshold).toBe(100);
    expect(DEFAULT_FILTER_CONFIG.anti_mass_mention.threshold).toBe(20);
    expect(DEFAULT_FILTER_CONFIG.anti_emoji_spam.threshold).toBe(12);
    expect(DEFAULT_FILTER_CONFIG.anti_nsfw_link.threshold).toBe(100);
    expect(DEFAULT_FILTER_CONFIG.anti_attachment_spam.threshold).toBe(20);
    expect(DEFAULT_FILTER_CONFIG.anti_zalgo_spam.threshold).toBe(1.5);
    expect(DEFAULT_FILTER_CONFIG.similar_message_spam.threshold).toBe(22);
    expect(DEFAULT_FILTER_CONFIG.character_limit_spam.threshold).toBe(0.08);
    expect(DEFAULT_FILTER_CONFIG.newline_spam.threshold).toBe(5);
    expect(DEFAULT_FILTER_CONFIG.blacklist_word.threshold).toBe(100);
    expect(DEFAULT_FILTER_CONFIG.image_moderation.threshold).toBe(100);
    expect(Object.values(DEFAULT_FILTER_CONFIG).every(filter => filter.punishment === "auto_mute")).toBe(true);
  });

  test("marks image moderation as premium-only", () => {
    expect(DEFAULT_FILTER_CONFIG.image_moderation.premiumOnly).toBe(true);
  });

  test("rejects malformed values and clamps heat to the supported range", () => {
    const config = readFilterConfig({ anti_spam: { enabled: true, threshold: -1, heat: 150 } });
    expect(config.anti_spam.enabled).toBe(true);
    expect(config.anti_spam.threshold).toBe(15);
    expect(config.anti_spam.heat).toBe(100);
  });
});

describe("Automod heat", () => {
  test("adds heat and triggers once the maximum is reached, then resets", () => {
    const result = advanceHeat(createHeatState(), 60, 1_000);
    const next = advanceHeat(result.state, 40, 1_000);
    expect(next.triggered).toBe(true);
    expect(next.state.heat).toBe(0);
    expect(next.state.offences).toBe(1);
  });

  test("decays one heat per three seconds without going below zero", () => {
    const result = advanceHeat({ heat: 20, lastUpdatedAt: 1_000, offences: 0, lastOffenceAt: 0 }, 0, 10_000);
    expect(result.state.heat).toBe(17);
  });

  test("applies the five Auto Mute escalation durations", () => {
    expect([1, 2, 3, 4, 5].map(autoMuteDurationMs)).toEqual([
      5 * 60_000, 15 * 60_000, 60 * 60_000, 6 * 60 * 60_000, 24 * 60 * 60_000,
    ]);
  });

  test("resets offence escalation after the configured cooldown window", () => {
    const state = { heat: 10, lastUpdatedAt: 1_000, offences: 4, lastOffenceAt: 1_000 };
    expect(advanceHeat(state, 10, 24 * 60 * 60_000 + 1_001).state.offences).toBe(0);
  });
});
