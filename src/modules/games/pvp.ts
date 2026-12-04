import { randomUUID } from "node:crypto";

export type PvpStatus = "pending" | "active" | "finished" | "declined";
export type PvpView = {
 id: string; guildId: string; status: PvpStatus; challengerId: string; opponentId: string;
 board: Array<"X" | "O" | null>; turn: string | null; winner: string | null; expiresAt: number;
};
type Session = PvpView;
type PvpAction = { type: "accept" | "decline" } | { type: "move"; position: number };
export type PvpActionResult = { ok: boolean; message: string; view?: PvpView };

const sessions = new Map<string, Session>();
const PENDING_TTL = 2 * 60_000;
const ACTIVE_TTL = 10 * 60_000;
const MAX_SESSIONS = 500;

function prune(now: number): void {
 for (const [id, session] of sessions) if (session.expiresAt <= now) sessions.delete(id);
 while (sessions.size > MAX_SESSIONS) {
  const oldest = sessions.keys().next().value as string | undefined;
  if (!oldest) break;
  sessions.delete(oldest);
 }
}
function viewOf(session: Session): PvpView {
 return { ...session, board: [...session.board] };
}
function winner(board: PvpView["board"]): "X" | "O" | null {
 const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
 for (const [a,b,c] of lines) {
  const value = board[a!];
  if (value && value === board[b!] && value === board[c!]) return value;
 }
 return null;
}

export function createPvpChallenge(guildId: string, challengerId: string, opponentId: string, now = Date.now()): PvpView {
 if (!guildId || !challengerId || !opponentId || challengerId === opponentId) throw new TypeError("A challenge needs two different server members.");
 prune(now);
 const session: Session = { id: randomUUID().replaceAll("-", "").slice(0, 16), guildId, status: "pending", challengerId, opponentId,
  board: Array(9).fill(null), turn: null, winner: null, expiresAt: now + PENDING_TTL };
 while (sessions.has(session.id)) session.id = randomUUID().replaceAll("-", "").slice(0, 16);
 sessions.set(session.id, session);
 return viewOf(session);
}

export function applyPvpAction(id: string, guildId: string, userId: string, action: PvpAction, now = Date.now()): PvpActionResult {
 prune(now);
 const session = sessions.get(id);
 if (!session) return { ok: false, message: "This challenge or game has expired." };\n if (session.guildId !== guildId) return { ok: false, message: "This game belongs to another server." };
 if (session.status === "pending") {
  if (action.type === "move") return { ok: false, message: "Accept the challenge before moving." };
  if (userId !== session.opponentId) return { ok: false, message: "Only the challenged member can respond." };
  if (action.type === "decline") {
   session.status = "declined"; session.expiresAt = now + 30_000;
   return { ok: true, message: "Challenge declined.", view: viewOf(session) };
  }
  session.status = "active"; session.turn = session.challengerId; session.expiresAt = now + ACTIVE_TTL;
  return { ok: true, message: "Challenge accepted. <@" + session.challengerId + "> plays X first.", view: viewOf(session) };
 }
 if (session.status !== "active") return { ok: false, message: "This game has already finished." };
 if (action.type !== "move") return { ok: false, message: "This challenge has already been accepted." };
 if (userId !== session.turn) return { ok: false, message: "It is not your turn." };
 if (!Number.isInteger(action.position) || action.position < 1 || action.position > 9) return { ok: false, message: "Choose a board position from 1 to 9." };
 const index = action.position - 1;
 if (session.board[index] !== null) return { ok: false, message: "That position is already occupied." };
 session.board[index] = userId === session.challengerId ? "X" : "O";
 const winningMark = winner(session.board);
 if (winningMark) {
  session.status = "finished"; session.winner = winningMark === "X" ? session.challengerId : session.opponentId;
  session.turn = null; session.expiresAt = now + 60_000;
  return { ok: true, message: "Winner: <@" + session.winner + ">.", view: viewOf(session) };
 }
 if (session.board.every(cell => cell !== null)) {
  session.status = "finished"; session.turn = null; session.expiresAt = now + 60_000;
  return { ok: true, message: "The game is a draw.", view: viewOf(session) };
 }
 session.turn = userId === session.challengerId ? session.opponentId : session.challengerId;
 session.expiresAt = now + ACTIVE_TTL;
 return { ok: true, message: "Next turn: <@" + session.turn + ">.", view: viewOf(session) };
}

export function clearPvpSessions(): void { sessions.clear(); }
