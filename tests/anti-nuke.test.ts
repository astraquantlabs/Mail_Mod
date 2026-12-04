import { describe, expect, test } from "bun:test";
import { isEscalationEvent, riskBucketForEvent, shouldEscalate, thresholdForEvent } from "../src/modules/security/risk-policy";

describe("anti-nuke risk policy", () => {
  test("monitors channel and role creation bursts", () => {
    expect(isEscalationEvent("channel_create")).toBe(true);
    expect(isEscalationEvent("role_create")).toBe(true);
  });
  test("requires a higher threshold for channel and role creation to reduce setup false positives", () => {
    expect(thresholdForEvent("channel_create", "balanced")).toBe(7);
    expect(thresholdForEvent("role_create", "strict")).toBe(5);
    expect(thresholdForEvent("channel_delete", "balanced")).toBe(4);
    expect(thresholdForEvent("channel_delete", "strict")).toBe(3);
    expect(shouldEscalate("channel_create", 4, thresholdForEvent("channel_create", "balanced"))).toBe(false);
    expect(shouldEscalate("channel_create", 7, thresholdForEvent("channel_create", "balanced"))).toBe(true);
  });
  test("keeps independent event families in separate escalation buckets", () => {\n    expect(riskBucketForEvent("channel_create")).toBe("creation");\n    expect(riskBucketForEvent("role_delete")).toBe("deletion");\n    expect(riskBucketForEvent("member_ban")).toBe("member_enforcement");\n    expect(riskBucketForEvent("webhook_update")).toBe("webhooks");\n    expect(riskBucketForEvent("dangerous_role_update")).toBe("permissions");\n  });\n  test("counts destructive actions toward escalation", () => {
    expect(isEscalationEvent("channel_delete")).toBe(true);
    expect(isEscalationEvent("member_ban")).toBe(true);
    expect(isEscalationEvent("webhook_delete")).toBe(true);
  });
  test("escalates only after configured threshold", () => {
    expect(shouldEscalate("channel_delete", 3, 4)).toBe(false);
    expect(shouldEscalate("channel_delete", 4, 4)).toBe(true);
    expect(shouldEscalate("unknown", 10, 4)).toBe(false);
  });
});
