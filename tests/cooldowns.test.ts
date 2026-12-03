import { describe, expect, test } from "bun:test";
import { Cooldowns } from "../src/core/cooldowns";
describe("Cooldowns", () => test("blocks before expiry and allows after expiry", () => {
  const c = new Cooldowns(); expect(c.check("u", 1000, 100)).toBe(0);
  expect(c.check("u", 1000, 500)).toBe(600); expect(c.check("u", 1000, 1200)).toBe(0);
}));
