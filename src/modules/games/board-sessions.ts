import { connectFourWinner, dropConnectFour, isConnectFourDraw, isTicTacToeDraw, ticTacToeWinner, type ConnectCell } from "./engine";
import { deleteGameSession, deleteGameSessionsByKind, getGameSession, listGameSessions, pruneGameSessions, saveGameSession } from "./session-store";

type BoardSession =
  | { kind: "tictactoe"; board: (string | null)[]; expiresAt: number }
  | { kind: "connect4"; board: ConnectCell[][]; expiresAt: number };

const sessions = new Map<string, BoardSession>();
const SESSION_KINDS = ["tictactoe", "connect4"] as const;
function isBoardSession(value: unknown): value is BoardSession {
  if (!value || typeof value !== "object") return false;
  const session = value as Record<string, unknown>;
  if (!Number.isSafeInteger(session.expiresAt)) return false;
  if (session.kind === "tictactoe") return Array.isArray(session.board) && session.board.length === 9 &&
    session.board.every(cell => cell === null || cell === "X" || cell === "O");
  if (session.kind === "connect4") return Array.isArray(session.board) && session.board.length === 6 &&
    session.board.every(row => Array.isArray(row) && row.length === 7 && row.every(cell => cell === null || cell === "R" || cell === "Y"));
  return false;
}
function persistSession(id: string, guildId: string, userId: string, session: BoardSession, now: number): void {
  saveGameSession({ sessionId:id, guildId, userId, kind:session.kind, state:session, expiresAt:session.expiresAt }, now);
}
function removeSession(id: string): void { sessions.delete(id); deleteGameSession(id); }
for (const stored of listGameSessions(SESSION_KINDS)) {
  if (isBoardSession(stored.state) && stored.kind === stored.state.kind) sessions.set(stored.sessionId, stored.state);
  else deleteGameSession(stored.sessionId);
}
const SESSION_TTL = 10 * 60_000;
const MAX_SESSIONS = 1_000;

function key(guildId: string, userId: string): string {
  return guildId + ":" + userId;
}
function prune(now: number): void {
  pruneGameSessions(now);
  for (const [id, session] of sessions) if (session.expiresAt <= now) removeSession(id);
  while (sessions.size >= MAX_SESSIONS) {
    const oldest = sessions.keys().next().value as string | undefined;
    if (!oldest) break;
    removeSession(oldest);
  }
}
function pickIndex(length: number, random: () => number): number {
  const value = random();
  if (!Number.isFinite(value)) return 0;
  return Math.min(length - 1, Math.max(0, Math.floor(value * length)));
}
function renderTicTacToe(board: (string | null)[]): string {
  return board.map((cell, index) => cell ?? String(index + 1))
    .reduce((output, cell, index) => output + (index % 3 === 0 ? "\n" : " | ") + cell, "");
}
function renderConnectFour(board: ConnectCell[][]): string {
  return board.map((row) => row.map((cell) => cell === "R" ? "🔴" : cell === "Y" ? "🟡" : "⚪").join("")).join("\n") +
    "\n1️⃣ 2️⃣ 3️⃣ 4️⃣ 5️⃣ 6️⃣ 7️⃣";
}
function finish(result: string): string {
  return result + "\nStart another with !game tictactoe or !game connect4.";
}

export function startBoardGame(
  guildId: string, userId: string, kind: "tictactoe" | "connect4", now = Date.now(),
): string {
  prune(now);
  if (kind === "tictactoe") {
    const board = Array<string | null>(9).fill(null);
    sessions.set(key(guildId, userId), { kind, board, expiresAt: now + SESSION_TTL });
  persistSession(key(guildId, userId), guildId, userId, sessions.get(key(guildId, userId))!, now);
    persistSession(key(guildId, userId), guildId, userId, sessions.get(key(guildId, userId))!, now);
    return "Tic-Tac-Toe started. You are X; the bot is O. Make a move with !game move <1-9>." + renderTicTacToe(board);
  }
  const board: ConnectCell[][] = Array.from({ length: 6 }, () => Array<ConnectCell>(7).fill(null));
  sessions.set(key(guildId, userId), { kind, board, expiresAt: now + SESSION_TTL });
  return "Connect Four started. You are 🔴; the bot is 🟡. Choose a column with !game move <1-7>.\n" + renderConnectFour(board);
}

export function moveBoardGame(
  guildId: string, userId: string, action: string, random: () => number = Math.random, now = Date.now(),
): string | null {
  prune(now);
  const id = key(guildId, userId);
  let session = sessions.get(id);
  if (!session) {
    const stored = getGameSession(id, now);
    if (stored && stored.guildId === guildId && stored.userId === userId && isBoardSession(stored.state) && stored.kind === stored.state.kind) {
      session = stored.state;
      sessions.set(id, session);
    } else if (stored) deleteGameSession(id);
  }
  if (!session) return null;

  if (session.kind === "tictactoe") {
    const position = Number(action.trim());
    if (!Number.isInteger(position) || position < 1 || position > 9) return "Choose a Tic-Tac-Toe position from 1 to 9.";
    const index = position - 1;
    if (session.board[index] !== null) return "That position is already occupied.";
    session.board[index] = "X";
    if (ticTacToeWinner(session.board) === "X") {
      removeSession(id);
      return finish("You win!\n" + renderTicTacToe(session.board));
    }
    if (isTicTacToeDraw(session.board)) {
      removeSession(id);
      return finish("Draw!\n" + renderTicTacToe(session.board));
    }
    const empty = session.board.map((cell, cellIndex) => cell === null ? cellIndex : -1).filter((cellIndex) => cellIndex >= 0);
    session.board[empty[pickIndex(empty.length, random)]!] = "O";
    if (ticTacToeWinner(session.board) === "O") {
      removeSession(id);
      return finish("The bot wins.\n" + renderTicTacToe(session.board));
    }
    if (isTicTacToeDraw(session.board)) {
      removeSession(id);
      return finish("Draw!\n" + renderTicTacToe(session.board));
    }
    persistSession(id, guildId, userId, session, now);
    return "Your turn.\n" + renderTicTacToe(session.board);
  }

  const column = Number(action.trim());
  if (!Number.isInteger(column) || column < 1 || column > 7) return "Choose a Connect Four column from 1 to 7.";
  if (!dropConnectFour(session.board, column - 1, "R")) return "That column is full.";
  if (connectFourWinner(session.board) === "R") {
    removeSession(id);
    return finish("You win!\n" + renderConnectFour(session.board));
  }
  if (isConnectFourDraw(session.board)) {
    removeSession(id);
    return finish("Draw!\n" + renderConnectFour(session.board));
  }
  const available = Array.from({ length: 7 }, (_, index) => index).filter((index) => session.board[0]![index] === null);
  if (available.length === 0) {
    removeSession(id);
    return finish("Draw!\n" + renderConnectFour(session.board));
  }
  dropConnectFour(session.board, available[pickIndex(available.length, random)]!, "Y");
  if (connectFourWinner(session.board) === "Y") {
    removeSession(id);
    return finish("The bot wins.\n" + renderConnectFour(session.board));
  }
  if (isConnectFourDraw(session.board)) {
    removeSession(id);
    return finish("Draw!\n" + renderConnectFour(session.board));
  }
  persistSession(id, guildId, userId, session, now);
  return "Your turn.\n" + renderConnectFour(session.board);
}

export function clearBoardSessions(): void {
  sessions.clear();
  deleteGameSessionsByKind(SESSION_KINDS);
}
export function resetBoardSessionCache(): void { sessions.clear(); }
