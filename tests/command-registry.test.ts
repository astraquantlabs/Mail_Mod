import { describe, expect, test } from "bun:test";
import { CommandRegistry } from "../src/core/command-registry";
import { SlashCommandBuilder } from "discord.js";
const base = { name: "ping", description: "Ping", access: "public" as const, slash: new SlashCommandBuilder().setName("ping").setDescription("Ping"), execute: async () => {} };
describe("CommandRegistry", () => {
  test("resolves aliases to the canonical command", () => { const r = new CommandRegistry(); r.register({ ...base, aliases: ["latency"] }); expect(r.resolve("latency")).toBe(r.resolve("ping")); });
  test("rejects duplicate aliases", () => { const r = new CommandRegistry(); r.register({ ...base, aliases: ["p"] }); expect(() => r.register({ ...base, name: "p" })).toThrow(); });
});
