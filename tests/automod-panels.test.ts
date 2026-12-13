import { describe, expect, test } from "bun:test";
import { AUTOMOD_FILTERS, DEFAULT_FILTER_SETTINGS, updateFilterSetting } from "../src/modules/automod/settings";
import { buildSetupAutomodPanel, buildMasterSettingsPanel, parseFilterModalInput } from "../src/modules/automod/panels";

describe("automod panels", () => {
  test("renders all fourteen filters in setup order with current enabled markers", () => {
    const settings = updateFilterSetting(DEFAULT_FILTER_SETTINGS, "anti_spam", { enabled: true });
    const panel = buildSetupAutomodPanel(settings);
    const description = panel.embed.data.description ?? "";
    expect(AUTOMOD_FILTERS).toHaveLength(14);
    expect(description).toContain("🟢 » Anti-Spam");
    expect(description).toContain("⚪ » Anti-Caps");
    expect(panel.components[0]?.components).toHaveLength(1);
    expect(panel.components[0]?.components[0]?.options).toHaveLength(14);
  });

  test("renders punishment, heat, Max marker, and on/off status", () => {
    const settings = updateFilterSetting(DEFAULT_FILTER_SETTINGS, "anti_links", { enabled: true, heat: 100, punishment: "ban" });
    const panel = buildMasterSettingsPanel(settings);
    const description = panel.embed.data.description ?? "";
    expect(description).toContain("Anti-Links » Ban • Heat: 100 (Max)");
    expect(description).toContain("🟢");
    expect(panel.components[0]?.components[0]?.options).toHaveLength(14);
  });
});

describe("automod filter modal validation", () => {
  test("accepts decimal heat and valid mute duration", () => {
    expect(parseFilterModalInput({ punishment: "mute", heat: "0.12", duration: "10m" }))
      .toEqual({ ok: true, value: { punishment: "mute", heat: 0.12, durationMinutes: 10 } });
  });

  test("rejects heat outside the supported range", () => {
    expect(parseFilterModalInput({ punishment: "ban", heat: "100.1", duration: "" }).ok).toBe(false);
    expect(parseFilterModalInput({ punishment: "ban", heat: "0", duration: "" }).ok).toBe(false);
  });

  test("requires and validates duration only for mute", () => {
    expect(parseFilterModalInput({ punishment: "mute", heat: "1", duration: "" }).ok).toBe(false);
    expect(parseFilterModalInput({ punishment: "kick", heat: "1", duration: "not-a-duration" }))
      .toEqual({ ok: true, value: { punishment: "kick", heat: 1, durationMinutes: 5 } });
    expect(parseFilterModalInput({ punishment: "mute", heat: "1", duration: "999d" }).ok).toBe(false);
  });

  test("normalizes supported punishment labels", () => {
    for (const punishment of ["Mute", "Kick", "Ban", "Auto Mute", "auto_mute"]) {
      expect(parseFilterModalInput({ punishment, heat: "15", duration: "10m" }).ok).toBe(true);
    }
    expect(parseFilterModalInput({ punishment: "delete", heat: "15", duration: "" }).ok).toBe(false);
  });
});
