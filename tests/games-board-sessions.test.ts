import "../src/database/migrate";
import { describe, expect, test } from "bun:test";
import { clearBoardSessions, moveBoardGame, resetBoardSessionCache, startBoardGame } from "../src/modules/games/board-sessions";
import { isConnectFourDraw, isTicTacToeDraw, type ConnectCell } from "../src/modules/games/engine";

describe("interactive board games", () => {
  test("Tic-Tac-Toe keeps state between moves and detects a player win", () => {
    clearBoardSessions();
    expect(startBoardGame("g", "u", "tictactoe", 100)).toContain("You are X");
    expect(moveBoardGame("g", "u", "1", () => 0, 101)).toContain("Your turn");
    expect(moveBoardGame("g", "u", "4", () => 0, 102)).toContain("Your turn");
    expect(moveBoardGame("g", "u", "7", () => 0, 103)).toContain("You win");
    expect(moveBoardGame("g", "u", "2", () => 0, 104)).toBeNull();
  });
  test("rejects invalid and occupied Tic-Tac-Toe positions", () => {
    clearBoardSessions();
    startBoardGame("g", "u", "tictactoe", 100);
    expect(moveBoardGame("g", "u", "0", () => 0, 101)).toContain("1 to 9");
    moveBoardGame("g", "u", "1", () => 0, 102);
    expect(moveBoardGame("g", "u", "1", () => 0, 103)).toContain("already occupied");
  });
  test("Tic-Tac-Toe recognizes a full board without a winner as a draw", () => {
    expect(isTicTacToeDraw(["X", "O", "X", "X", "O", "O", "O", "X", "X"])).toBe(true);
  });
  test("Connect Four recognizes a full board without a winner as a draw", () => {
    const rows = ["YRRYRYR", "RRYRRYR", "RYYRYRR", "RYRRYRY", "YYRYRYY", "RRYYRYR"];
    const board = rows.map((row) => [...row] as ConnectCell[]);
    expect(isConnectFourDraw(board)).toBe(true);
  });
  test("Connect Four validates columns and persists the board", () => {
    clearBoardSessions();
    expect(startBoardGame("g", "u", "connect4", 100)).toContain("Connect Four");
    expect(moveBoardGame("g", "u", "8", () => 0, 101)).toContain("1 to 7");
    expect(moveBoardGame("g", "u", "1", () => 0, 102)).toContain("Your turn");
  });
  test("board sessions expire", () => {
    clearBoardSessions();
    startBoardGame("g", "u", "tictactoe", 100);
    expect(moveBoardGame("g", "u", "1", () => 0, 100 + 10 * 60_000 + 1)).toBeNull();
  });
});

test("board sessions survive a process-local cache reset", () => {
  clearBoardSessions();
  startBoardGame("persist-guild", "persist-user", "tictactoe", Date.now() + 1_000);
  resetBoardSessionCache();
  expect(moveBoardGame("persist-guild", "persist-user", "1")).toContain("Your turn");
  clearBoardSessions();
});
