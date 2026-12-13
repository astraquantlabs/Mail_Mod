import { describe, expect, test } from "bun:test";
import { DEFAULT_AUTOMOD_FILTERS, readAutomodFilterSettings, updateAutomodFilter } from "../src/modules/automod/filter-settings";

describe("automod filter settings", () => {
  test("defines all fourteen filters disabled with the requested heat values", () => {
    const settings = readAutomodFilterSettings({});
    expect(Object.values(settings)).toHaveLength(14);
    expect(Object.values(settings).every(filter => !filter.enabled)).toBe(true);
    expect([
      settings.anti_spam.heat, settings.anti_caps.heat, settings.anti_link.heat,
      settings.anti_invites.heat, settings.anti_mass_mention.heat, settings.anti_emoji_spam.heat,
      settings.anti_nsfw_link.heat, settings.anti_attachment_spam.heat, settings.anti_zalgo_spam.heat,
      settings.similar_message_spam.heat, settings.character_limit_spam.heat,
      settings.new_line_spam.heat, settings.blacklist_word.heat, settings.image_moderation.heat,
    ]).toEqual([15, 0.12, 100, 100, 20, 12, 100, 20, 1.5, 22, 0.08, 5, 100, 100]);
    expect(settings.image_moderation.premiumOnly).toBe(true);
    expect(DEFAULT_AUTOMOD_FILTERS).toBeDefined();
  });

  test("falls back to safe defaults for invalid persisted values", () => {
    const settings = readAutomodFilterSettings({ anti_spam: { enabled: true, heat: -1, punishment: "shell" } });
    expect(settings.anti_spam).toEqual({ enabled: true, heat: 15, punishment: "auto_mute" });
  });

  test("updates one filter without changing other filter defaults", () => {
    const settings = updateAutomodFilter({}, "anti_spam", { enabled: true, heat: 18 });
    expect(settings.anti_spam).toMatchObject({ enabled: true, heat: 18 });
    expect(settings.anti_caps.enabled).toBe(false);
  });

  test("rejects heat values outside the supported range", () => {
    expect(() => updateAutomodFilter({}, "anti_spam", { heat: 0 })).toThrow();
    expect(() => updateAutomodFilter({}, "anti_spam", { heat: 101 })).toThrow();
  });
});