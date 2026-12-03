import { describe, expect, test } from "bun:test";
import { parseMention, parsePrefix } from "../src/core/command-parser";
describe("command parser", () => {
  test("parses prefix and args", () => expect(parsePrefix("!pypi discord.py", "!")).toEqual({ kind: "command", name: "pypi", args: ["discord.py"] }));
  test("parses both mention formats", () => {
    expect(parseMention("<@12345678901234567> ping", "12345678901234567")).toEqual({ kind: "command", name: "ping", args: [] });
    expect(parseMention("<@!12345678901234567> help", "12345678901234567")).toEqual({ kind: "command", name: "help", args: [] });
  });
  test("bare mention shows help", () => expect(parseMention("<@12345678901234567>", "12345678901234567")).toEqual({ kind: "help" }));
  test("mention in a sentence never executes", () => expect(parseMention("hi <@12345678901234567> ping", "12345678901234567")).toEqual({ kind: "none" }));
  test("ignores other bot mentions", () => expect(parseMention("<@12345678901234568> ping", "12345678901234567")).toEqual({ kind: "none" }));
});
