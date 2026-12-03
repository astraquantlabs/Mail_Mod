import { describe, expect, test } from "bun:test";
import { isEscalationEvent, shouldEscalate } from "../src/modules/security/risk-policy";

describe("anti-nuke risk policy", () => {
  test("does not treat ordinary channel creation as destructive escalation", () => {
    expect(isEscalationEvent("channel_create")).toBe(false);
  });
  test("does not treat ordinary role creation as destructive escalation", () => {
    expect(isEscalationEvent("role_create")).toBe(false);
  });
  test("counts destructive actions toward escalation", () => {
    expect(isEscalationEvent("channel_delete")).toBe(true);
    expect(isEscalationEvent("member_ban")).toBe(true);
    expect(isEscalationEvent("webhook_delete")).toBe(true);
  });
  test("escalates only after configured threshold", () => {
    expect(shouldEscalate("channel_delete", 3, 4)).toBe(false);
    expect(shouldEscalate("channel_delete", 4, 4)).toBe(true);
    expect(shouldEscalate("channel_create", 10, 4)).toBe(false);
  });
});
