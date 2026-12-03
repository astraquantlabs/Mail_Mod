import { describe, expect, test } from "bun:test";
import { isHoneypotChannel } from "../src/modules/security/honeypot-policy";

describe("honeypot command isolation", () => {
  test("identifies the configured honeypot channel", () => {
    expect(isHoneypotChannel("protected", "protected")).toBe(true);
  });
  test("does not classify other channels as honeypot channels", () => {
    expect(isHoneypotChannel("ordinary", "protected")).toBe(false);
  });
  test("does not classify any channel when honeypot is disabled", () => {
    expect(isHoneypotChannel("ordinary", null)).toBe(false);
  });
});
