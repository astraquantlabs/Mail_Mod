import { describe, expect, test } from "bun:test";
import {
  AUTOMOD_FILTERS,
  DEFAULT_FILTER_SETTINGS,
  readFilterSettings,
  updateFilterSetting,
  getFilterForRule,
  AUTO_MUTE_ESCALATION_MINUTES,
  getAutoMuteDurationMinutes,
} from "../src/modules/automod/settings";
import { addHeat, clearHeatState, getHeat } from "../src/modules/automod/heat";

describe("automod filter settings", () => {
  test("defines all fourteen requested filters and disables each by default", () => {
    expect(AUTOMOD_FILTERS).toHaveLength(14);
    expect(Object.values(DEFAULT_FILTER_SETTINGS).every((item) => !item.enabled)).toBe(true);
  });

  test("preserves configured heat and punishment while rejecting invalid values", () => {
    const settings = readFilterSettings({
      anti_spam: { enabled: true, heat: 15, punishment: "auto_mute" },
      anti_caps: { enabled: true, heat: -1, punishment: "delete_everyone" },
    });
    expect(settings.anti_spam).toMatchObject({ enabled: true, heat: 15, punishment: "auto_mute" });
    expect(settings.anti_caps).toMatchObject({ enabled: false, heat: 0.12, punishment: "auto_mute" });
  });

  test("updates one filter without mutating other filters", () => {
    const updated = updateFilterSetting(DEFAULT_FILTER_SETTINGS, "anti_spam", { enabled: true, heat: 20 });
    expect(updated.anti_spam).toMatchObject({ enabled: true, heat: 20 });
    expect(updated.anti_caps).toEqual(DEFAULT_FILTER_SETTINGS.anti_caps);
  });

  test("maps detector rules to their configured filter", () => {
    expect(getFilterForRule("message_burst")).toBe("anti_spam");
    expect(getFilterForRule("discord_invite")).toBe("anti_invites");
    expect(getFilterForRule("candidate_profanity_review")).toBe("blacklist_words");
    expect(getFilterForRule("unknown_review_signal")).toBeNull();
  });

  test("uses the requested automatic mute escalation durations", () => {
    expect(AUTO_MUTE_ESCALATION_MINUTES).toEqual([5, 15, 60, 360, 1440]);
    expect(getAutoMuteDurationMinutes(1)).toBe(5);
    expect(getAutoMuteDurationMinutes(5)).toBe(1440);
    expect(getAutoMuteDurationMinutes(9)).toBe(1440);
  });
});

describe("automod heat", () => {
  test("decays by one point per three seconds and is isolated by guild", () => {
    clearHeatState();
    expect(addHeat("guild-a", "user", 15, 1_000).heat).toBe(15);
    expect(getHeat("guild-a", "user", 4_000)).toBe(14);
    expect(getHeat("guild-b", "user", 4_000)).toBe(0);
  });

  test("caps heat at one hundred and resets after a trigger", () => {
    clearHeatState();
    const result = addHeat("guild", "user", 120, 10_000);
    expect(result.heat).toBe(100);
    expect(result.triggered).toBe(true);
    expect(getHeat("guild", "user", 10_000)).toBe(0);
  });
});
