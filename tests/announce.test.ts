import { describe, expect, test } from "bun:test";
import { parseAnnouncementPing, parsePrefixAnnouncement } from "../src/commands/announce";

const channel = "1579150582315352235";

describe("announcement prefix parser", () => {
  test("preserves the user's multiline rules text", () => {
    const parsed = parsePrefixAnnouncement(
      "<#" + channel + "> D.H RULES 🏡\n\nWelcome to Developers Home!\n\n1. 🤝 Respect Everyone\nTreat all members respectfully.",
      "11111111111111111",
    );
    expect(parsed).toEqual({
      channelId: channel,
      title: "D.H RULES 🏡",
      body: "Welcome to Developers Home!\n\n1. 🤝 Respect Everyone\nTreat all members respectfully.",
    });
  });

  test("supports pipe-delimited syntax without flattening body newlines", () => {
    expect(parsePrefixAnnouncement(
      "<#" + channel + "> | Rules | # Heading\n\n• **Respect:** everyone",
      "11111111111111111",
    )).toEqual({
      channelId: channel,
      title: "Rules",
      body: "# Heading\n\n• **Respect:** everyone",
    });
  });

  test("defaults to the current channel when no target is supplied", () => {
    expect(parsePrefixAnnouncement("News\nBody text", "11111111111111111")).toEqual({
      channelId: "11111111111111111",
      title: "News",
      body: "Body text",
    });
  });

  test("accepts explicit everyone and here pings", () => {
    expect(parseAnnouncementPing("@everyone")).toEqual({
      content: "@everyone",
      allowedMentions: { parse: ["everyone"], roles: [] },
    });
    expect(parseAnnouncementPing("@here")).toEqual({
      content: "@here",
      allowedMentions: { parse: ["everyone"], roles: [] },
    });
  });

  test("accepts a single role mention and rejects arbitrary ping text", () => {
    expect(parseAnnouncementPing("<@&12345678901234567>")).toEqual({
      content: "<@&12345678901234567>",
      allowedMentions: { parse: [], roles: ["12345678901234567"] },
    });
    expect(parseAnnouncementPing("somebody")).toBeNull();
  });

  test("rejects empty title or body and malformed channel IDs", () => {
    expect(parsePrefixAnnouncement("<#bad> Title\nBody", "11111111111111111")).toBeNull();
    expect(parsePrefixAnnouncement("Title only", "11111111111111111")).toBeNull();
  });
});
