import { describe, expect, test } from "bun:test";
import { calculateHitChance, calculateUpgradeCost, getUpgradeCost, rollSnowballHit, snowballCapacity, snowballCollectAmount, snowballCollectCooldown, MAX_UPGRADE_LEVEL } from "../src/modules/snowball/engine";
describe("snowball calculations", () => {
  test("hit chance stays within bounds", () => { expect(calculateHitChance(-20)).toBe(0.1); expect(calculateHitChance(100)).toBe(0.85); });
  test("upgrade cost increases with each level", () => { expect(calculateUpgradeCost(100, 2)).toBe(250); });
  test("hit roll uses deterministic injected random value", () => { expect(rollSnowballHit(0.1, 0)).toBe(true); expect(rollSnowballHit(0.9, 0)).toBe(false); });
  test("pocket and shovel upgrades increase inventory", () => { expect(snowballCapacity(2)).toBe(40); expect(snowballCollectAmount(2, 10)).toBe(5); });
  test("warm mittens reduce collection cooldown without removing it", () => { expect(snowballCollectCooldown(3)).toBe(45_000); expect(snowballCollectCooldown(100)).toBe(15_000); });
  test("rejects arbitrary upgrade names and caps upgrade levels", () => {
    expect(getUpgradeCost("arbitrary", 0)).toBeNull();
    expect(getUpgradeCost("aim", MAX_UPGRADE_LEVEL)).toBeNull();
    expect(getUpgradeCost("aim", -1)).toBeNull();
    expect(getUpgradeCost("aim", 0)).toBe(200);
  });
  test("rejects invalid upgrade cost inputs", () => {
    expect(() => calculateUpgradeCost(-1, 0)).toThrow();
    expect(() => calculateUpgradeCost(100, -1)).toThrow();
  });
});
