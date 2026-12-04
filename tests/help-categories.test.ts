import { describe, expect, test } from "bun:test";
import { CommandRegistry } from "../src/core/command-registry";
import type { BotCommand } from "../src/core/command-types";
import { SlashCommandBuilder } from "discord.js";

function command(name: string, category: NonNullable<BotCommand["category"]>): BotCommand {
  return {
    name, description: name + " command", category, access: "public",
    slash: new SlashCommandBuilder().setName(name).setDescription(name + " command"),
    async execute() {},
  };
}

describe("help categories", () => {
  test("categories are derived from registered command metadata", () => {
    const registry = new CommandRegistry();
    registry.register(command("ping", "Basic"));
    registry.register(command("mod", "Moderation"));
    registry.register(command("setup", "ServerAdmin"));
    expect(registry.categories()).toEqual(["Basic", "Moderation", "ServerAdmin"]);
  });

  test("aliases resolve to the same command", () => {
    const registry = new CommandRegistry();
    registry.register({ ...command("help", "Basic"), aliases: ["commands"] });
    expect(registry.resolve("commands")?.name).toBe("help");
  });
});
