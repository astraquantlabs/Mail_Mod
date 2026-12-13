import { describe, expect, test } from "bun:test";
import { advanceHeat, autoMuteDurationMs, createHeatState } from "../src/modules/automod/heat";

describe("automod heat escalation", () => {
  test("adds heat and triggers at one hundred, then resets heat and increments offences", () => {
    const first = advanceHeat(createHeatState(), 60, 1_000);
    const second = advanceHeat(first.state, 40, 1_000);
    expect(second.triggered).toBe(true);
    expect(second.state.heat).toBe(0);
    expect(second.state.offences).toBe(1);
  });

  test("decays one heat point every three seconds", () => {
    const result = advanceHeat({ heat: 20, lastUpdatedAt: 1_000, offences: 0, lastOffenceAt: 0 }, 0, 10_000);
    expect(result.state.heat).toBe(17);
  });

  test("uses the five requested Auto Mute durations", () => {
    expect([1, 2, 3, 4, 5].map(autoMuteDurationMs)).toEqual([
      5 * 60_000, 15 * 60_000, 60 * 60_000, 6 * 60 * 60_000, 24 * 60 * 60_000,
    ]);
  });

  test("resets offence escalation after twenty-four hours", () => {
    const state = { heat: 10, lastUpdatedAt: 1_000, offences: 4, lastOffenceAt: 1_000 };
    expect(advanceHeat(state, 10, 24 * 60 * 60_000 + 1_001).state.offences).toBe(0);
  });
});
