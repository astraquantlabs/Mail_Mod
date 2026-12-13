import { describe, expect, test } from "bun:test";
import {
  parseAccentColor,
  splitAnnouncementBody,
  splitAnnouncementSections,
  validateBannerUrl,
} from "../src/commands/announce-format";

describe("announcement formatting", () => {
  test("splits long content without losing newlines or Markdown", () => {
    const body = "# Rules\n\n• **Respect:** everyone\n" + "A useful sentence. ".repeat(250);
    const chunks = splitAnnouncementBody(body, 180);
    expect(chunks.join("")).toBe(body);
    expect(chunks.every(chunk => chunk.length <= 180)).toBe(true);
    expect(chunks.join("")).toContain("# Rules\n\n• **Respect:** everyone\n");
  });

  test("splits at whitespace rather than inside words", () => {
    const chunks = splitAnnouncementBody("alpha beta gamma delta", 10);
    expect(chunks).toEqual(["alpha ", "beta ", "gamma ", "delta"]);
  });

  test("rejects a single word that cannot fit in the limit", () => {
    expect(() => splitAnnouncementBody("supercalifragilistic", 5)).toThrow();
  });

  test("parses six-digit hex accent colors", () => {
    expect(parseAccentColor("#F5C542")).toBe(0xf5c542);
    expect(parseAccentColor("invalid")).toBeNull();
  });

  test("accepts secure banner URLs only", () => {
    expect(validateBannerUrl("https://example.com/banner.png")).toBe("https://example.com/banner.png");
    expect(validateBannerUrl("javascript:alert(1)")).toBeNull();
    expect(validateBannerUrl("http://example.com/banner.png")).toBeNull();
  });

  test("splits sections on standalone horizontal rules", () => {
    expect(splitAnnouncementSections("First\nline\n---\nSecond")).toEqual(["First\nline", "Second"]);
  });
});
