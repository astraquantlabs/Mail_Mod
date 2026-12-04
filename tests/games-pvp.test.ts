import { describe, expect, test } from "bun:test";
import { applyPvpAction, clearPvpSessions, createPvpChallenge } from "../src/modules/games/pvp";

describe("Tic-Tac-Toe PvP challenge state", () => {
 test("only the challenged member can accept and only the active player can move", () => {
  clearPvpSessions();
  const challenge = createPvpChallenge("guild", "alice", "bob", 100);
  expect(applyPvpAction(challenge.id, "guild", "mallory", { type: "accept" }, 101).ok).toBe(false);
  expect(applyPvpAction(challenge.id, "guild", "bob", { type: "accept" }, 102).view?.turn).toBe("alice");
  expect(applyPvpAction(challenge.id, "guild", "bob", { type: "move", position: 1 }, 103).ok).toBe(false);
  expect(applyPvpAction(challenge.id, "guild", "alice", { type: "move", position: 1 }, 104).view?.turn).toBe("bob");
 });
 test("rejects occupied cells and detects a winner", () => {
  clearPvpSessions();
  const challenge = createPvpChallenge("guild", "alice", "bob", 100);
  applyPvpAction(challenge.id, "guild", "bob", { type: "accept" }, 101);
  applyPvpAction(challenge.id, "guild", "alice", { type: "move", position: 1 }, 102);
  expect(applyPvpAction(challenge.id, "guild", "bob", { type: "move", position: 1 }, 103).message).toContain("occupied");
  applyPvpAction(challenge.id, "guild", "bob", { type: "move", position: 4 }, 104);
  applyPvpAction(challenge.id, "guild", "alice", { type: "move", position: 2 }, 105);
  applyPvpAction(challenge.id, "guild", "bob", { type: "move", position: 5 }, 106);
  const final = applyPvpAction(challenge.id, "guild", "alice", { type: "move", position: 3 }, 107);
  expect(final.ok).toBe(true);
  expect(final.view?.status).toBe("finished");
  expect(final.view?.winner).toBe("alice");
 });
 test("only the opponent can decline a challenge", () => {
  clearPvpSessions();
  const challenge = createPvpChallenge("guild", "alice", "bob", 100);
  expect(applyPvpAction(challenge.id, "guild", "alice", { type: "decline" }, 101).ok).toBe(false);
  const declined = applyPvpAction(challenge.id, "guild", "bob", { type: "decline" }, 102);
  expect(declined.view?.status).toBe("declined");
 });
 test("rejects buttons copied into a different server", () => {\n  clearPvpSessions();\n  const challenge = createPvpChallenge("guild-a", "alice", "bob", 100);\n  expect(applyPvpAction(challenge.id, "guild-b", "bob", { type: "accept" }, 101).ok).toBe(false);\n });\n test("challenge expires and cannot be accepted later", () => {
  clearPvpSessions();
  const challenge = createPvpChallenge("guild", "alice", "bob", 100);
  expect(applyPvpAction(challenge.id, "guild", "bob", { type: "accept" }, 100 + 2 * 60_000 + 1).ok).toBe(false);
 });
});
