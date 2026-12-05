import { describe, expect, test } from "bun:test";
import { basicCommands, getAfkStatus, clearAfkStatus } from "../src/commands/basic";

describe("basic commands", () => {
  test("command names are unique and slash names match", () => {
    const names = basicCommands.map(command => command.name);
    expect(new Set(names).size).toBe(names.length);
    for (const command of basicCommands) {
      expect(command.category).toBe("Basic");
      expect(command.slash.toJSON().name).toBe(command.name);
    }
  });
  test("unknown AFK records are absent and clearing is idempotent", () => {
    expect(getAfkStatus("missing-user")).toBeNull();
    expect(clearAfkStatus("missing-user")).toBe(false);
  });
});
