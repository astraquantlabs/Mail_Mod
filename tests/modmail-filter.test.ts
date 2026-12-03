import { describe, expect, test } from "bun:test";
import { isBotCommandMessage } from "../src/modules/modmail/message-filter";

describe("modmail command filtering", () => {
  test("does not forward prefix commands from staff into user DMs", () => {
    expect(isBotCommandMessage("!modmail note private staff note", "!", "12345678901234567")).toBe(true);
  });
  test("does not forward bot-mention commands from staff", () => {
    expect(isBotCommandMessage("<@!12345678901234567> modmail note private", "!", "12345678901234567")).toBe(true);
  });
  test("allows ordinary staff replies", () => {
    expect(isBotCommandMessage("Hello, we have reviewed your request.", "!", "12345678901234567")).toBe(false);
  });
});
