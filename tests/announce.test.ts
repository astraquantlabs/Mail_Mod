import { describe, expect, test } from "bun:test";
import { parsePrefixAnnouncement } from "../src/commands/announce";

describe("announcement prefix parser", () => {
  test("parses a channel, title and body separated by pipes", () => {
    expect(parsePrefixAnnouncement(["<#12345678901234567>", "|", "Release", "|", "Version 2 is live"]))
      .toEqual({ channelId: "12345678901234567", title: "Release", body: "Version 2 is live" });
  });
  test("rejects missing fields and malformed channel IDs", () => {
    expect(parsePrefixAnnouncement(["not-a-channel", "|", "Title", "|", "Body"])).toBeNull();
    expect(parsePrefixAnnouncement(["<#12345678901234567>", "|", "Title"])).toBeNull();
  });
  test("keeps additional separators in the announcement body", () => {
    expect(parsePrefixAnnouncement(["12345678901234567", "|", "Title", "|", "A | B"]))
      .toEqual({ channelId: "12345678901234567", title: "Title", body: "A | B" });
  });
});
