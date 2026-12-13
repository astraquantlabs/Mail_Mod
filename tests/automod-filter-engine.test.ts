import { describe, expect, test } from "bun:test";
import { applyHeat, toFilterHits } from "../src/modules/automod/filter-engine";
import { DEFAULT_FILTER_SETTINGS, updateFilterSetting } from "../src/modules/automod/settings";
import { formatMuteDuration, parseMuteDuration } from "../src/modules/automod/duration";

describe("filter engine", () => {
  test("ignores findings whose filters are disabled", () => {
    const hits = toFilterHits([{ rule: "message_burst", score: 60, reason: "burst" }], DEFAULT_FILTER_SETTINGS);
    expect(hits).toEqual([]);
  });
  test("maps enabled findings to their own configured heat", () => {
    const settings = updateFilterSetting(DEFAULT_FILTER_SETTINGS, "anti_spam", { enabled: true, heat: 15 });
    expect(toFilterHits([{ rule: "message_burst", score: 60, reason: "burst" }], settings))
      .toEqual([{ filterId: "anti_spam", heat: 15, reason: "burst", rule: "message_burst" }]);
  });
  test("adds fractional heat per capital character", () => {
    const settings = updateFilterSetting(DEFAULT_FILTER_SETTINGS, "anti_caps", { enabled: true, heat: 0.12 });
    const hits = applyHeat([{ filterId: "anti_caps", heat: 0.12, reason: "caps", rule: "excessive_caps" }], "ABCDEFGHIJKLMNOP", settings);
    expect(hits[0]?.heat).toBeCloseTo(1.92);
  });
  test("adds character-limit heat per character beyond the fixed limit", () => {
    const settings = updateFilterSetting(DEFAULT_FILTER_SETTINGS, "character_limit", { enabled: true, heat: 0.08 });
    const hits = applyHeat([{ filterId: "character_limit", heat: 0.08, reason: "long", rule: "character_limit" }], "a".repeat(1_810), settings);
    expect(hits[0]?.heat).toBeCloseTo(0.8);
  });
});
describe("mute duration parser", () => {
  test("parses minutes, hours, and days within Discord's 28-day maximum", () => {
    expect(parseMuteDuration("10m")).toBe(10);
    expect(parseMuteDuration("1h")).toBe(60);
    expect(parseMuteDuration("1d")).toBe(1440);
    expect(parseMuteDuration("28d")).toBe(40320);
  });
  test("rejects malformed, zero, and over-limit durations", () => {
    expect(parseMuteDuration("0m")).toBeNull();
    expect(parseMuteDuration("10")).toBeNull();
    expect(parseMuteDuration("29d")).toBeNull();
  });
  test("formats durations using the largest exact unit", () => {
    expect(formatMuteDuration(1440)).toBe("1d");
    expect(formatMuteDuration(60)).toBe("1h");
    expect(formatMuteDuration(10)).toBe("10m");
  });
});
