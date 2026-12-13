import { describe, expect, test } from "bun:test";
import { parseAccentColor, splitAnnouncementBody, validateBannerUrl } from "../src/commands/announce-format";

describe("announcement formatting", () => {
  test("preserves headings, blank lines, bullets and line breaks", () => {
    const body = "# D.H RULES 🏡\n\nWelcome to Developers Home.\n\n1. 🤝 Respect Everyone\nTreat members respectfully.\n\n• **Help:** Be patient.";
    expect(splitAnnouncementBody(body)).toEqual([body]);
  });

  test("splits long announcements at line boundaries without losing text", () => {
    const body = ["# Rules", ...Array.from({ length: 80 }, (_, i) => `\n${i + 1}. Rule ${i + 1}: ${"Keep this community useful. ".repeat(5)}`)].join("");
    const chunks = splitAnnouncementBody(body, 400);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every(chunk => chunk.length <= 400)).toBe(true);
    expect(chunks.join("")).toBe(body);
  });

  test("rejects a single unbreakable word longer than the component limit", () => {
    expect(() => splitAnnouncementBody("x".repeat(401), 400)).toThrow("single word");
  });

  test("parses hex colors with or without a hash", () => {
    expect(parseAccentColor("#F5C542")).toBe(0xf5c542);
    expect(parseAccentColor("5865F2")).toBe(0x5865f2);
    expect(parseAccentColor("red")).toBeNull();
  });

  test("accepts only public HTTP(S) banner URLs", () => {
    expect(validateBannerUrl("https://example.com/banner.png")).toBe("https://example.com/banner.png");
    expect(validateBannerUrl("javascript:alert(1)")).toBeNull();
    expect(validateBannerUrl("not a url")).toBeNull();
  });
});
