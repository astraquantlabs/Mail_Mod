import { describe, expect, test } from "bun:test";
import { calculateAutomodPunishment } from "../src/modules/automod/punishment";
import { DEFAULT_AUTOMOD_POLICY, readAutomodPolicy } from "../src/modules/automod/config";

describe("automod escalation", () => {
  test("preserves the existing default strike escalation", () => {
    expect(calculateAutomodPunishment(2).timeoutMs).toBe(0);
    expect(calculateAutomodPunishment(3).timeoutMs).toBe(300_000);
    expect(calculateAutomodPunishment(5).timeoutMs).toBe(1_800_000);
  });
  test("uses per-guild configured escalation tiers", () => {
    const policy = readAutomodPolicy({ ...DEFAULT_AUTOMOD_POLICY, firstTimeoutStrikes: 2, firstTimeoutMinutes: 10, secondTimeoutStrikes: 4, secondTimeoutMinutes: 60 });
    expect(calculateAutomodPunishment(2, policy).timeoutMs).toBe(600_000);
    expect(calculateAutomodPunishment(4, policy).timeoutMs).toBe(3_600_000);
  });
  test("rejects unsafe or malformed stored policy by falling back to safe defaults", () => {
    expect(readAutomodPolicy({ deleteThreshold: 1, firstTimeoutMinutes: 99 })).toEqual(DEFAULT_AUTOMOD_POLICY);
    expect(readAutomodPolicy({ secondTimeoutStrikes: 2, firstTimeoutStrikes: 3 })).toEqual(DEFAULT_AUTOMOD_POLICY);
  });
  test("clamps negative strike counts to zero", () => {
    expect(calculateAutomodPunishment(-4).timeoutMs).toBe(0);
  });
});
