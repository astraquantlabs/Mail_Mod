import { describe, expect, test } from "bun:test";
import { formatCommandEntry } from "../src/commands/help";
import type { BotCommand } from "../src/core/command-types";
import { SlashCommandBuilder } from "discord.js";
import { EMBED_COLORS, errorEmbed, infoEmbed, responseEmbed, successEmbed, warnEmbed } from "../src/embeds";

function command(overrides: Partial<BotCommand> = {}): BotCommand {
  return {
    name: "ping",
    description: "Show gateway latency.",
    category: "Basic",
    access: "public",
    slash: new SlashCommandBuilder().setName("ping").setDescription("Show gateway latency."),
    async execute() {},
    ...overrides,
  };
}

describe("command presentation", () => {
  test("formats a command with its description and explicit usage", () => {
    expect(formatCommandEntry(command({ usage: "/ping" }))).toBe(
      "**/ping**\n> Show gateway latency.\n> Usage: /ping",
    );
  });

  test("falls back to the command name when usage metadata is absent", () => {
    expect(formatCommandEntry(command())).toContain("Usage: /ping");
  });

  test("all shared embed variants carry the Programming Bot identity", () => {
    for (const embed of [
      successEmbed("Saved"),
      errorEmbed("Failed"),
      warnEmbed("Careful"),
      infoEmbed("Details"),
      responseEmbed("Pong!"),
    ]) {
      expect(embed.toJSON().author?.name).toBe("Programming Bot");
      expect(embed.toJSON().footer?.text).toBe("Open-source Discord utility");
      expect(embed.toJSON().timestamp).toBeDefined();
    }
  });

  test("plain-text compatibility replies use semantic status colors", () => {
    expect(responseEmbed("Invalid message ID").toJSON().color).toBe(EMBED_COLORS.error);
    expect(responseEmbed("Please wait 3s before trying again.").toJSON().color).toBe(EMBED_COLORS.warning);
    expect(responseEmbed("Deleted 5 recent messages.").toJSON().color).toBe(EMBED_COLORS.success);
    expect(responseEmbed("Pong!").toJSON().color).toBe(EMBED_COLORS.info);
  });

  test("embed helpers respect Discord title and description limits", () => {
    const embed = infoEmbed("x".repeat(300), "y".repeat(5000)).toJSON();
    expect(embed.title).toHaveLength(256);
    expect(embed.description).toHaveLength(4096);
  });
});
