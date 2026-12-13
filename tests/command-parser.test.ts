import { describe, expect, test } from "bun:test";
import { parseMention, parsePrefix } from "../src/core/command-parser";
describe("command parser", () => {
  test("parses prefix and args", () => expect(parsePrefix("!pypi discord.py", "!")).toEqual({ kind: "command", name: "pypi", args: ["discord.py"], rawArgs: "discord.py" }));
  test("preserves multiline raw arguments for announcement commands", () => {
    expect(parsePrefix("!announce <#12345678901234567> Rules\n\n# Heading\n• item", "!"))
      .toEqual({ kind: "command", name: "announce", args: ["<#12345678901234567>", "Rules", "#", "Heading", "•", "item"], rawArgs: "<#12345678901234567> Rules\n\n# Heading\n• item" });
  });
  test("parses both mention formats", () => {
    expect(parseMention("<@12345678901234567> ping", "12345678901234567")).toEqual({ kind: "command", name: "ping", args: [], rawArgs: "" });
    expect(parseMention("<@!12345678901234567> help", "12345678901234567")).toEqual({ kind: "command", name: "help", args: [], rawArgs: "" });
  });
  test("bare mention shows help", () => expect(parseMention("<@12345678901234567>", "12345678901234567")).toEqual({ kind: "help" }));
  test("mention in a sentence never executes", () => expect(parseMention("hi <@12345678901234567> ping", "12345678901234567")).toEqual({ kind: "none" }));
  test("ignores other bot mentions", () => expect(parseMention("<@12345678901234568> ping", "12345678901234567")).toEqual({ kind: "none" }));
});
