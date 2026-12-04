import type { Database } from "bun:sqlite";

export const GAME_SESSION_KINDS = ["tictactoe","connect4","trivia","hangman","wordle","minesweeper","blackjack","pvp_tictactoe","pvp_connect4"] as const;
export type GameSessionKind = typeof GAME_SESSION_KINDS[number];
export type StoredGameSession = { sessionId: string; guildId: string; userId: string; kind: GameSessionKind; state: unknown; expiresAt: number; updatedAt: number };
type SessionRow = { session_id:string; guild_id:string; user_id:string; kind:string; state_json:string; expires_at:number; updated_at:number };
const MAX_STATE_BYTES = 32 * 1024;

function isKind(value: string): value is GameSessionKind { return (GAME_SESSION_KINDS as readonly string[]).includes(value); }
function decode(row: SessionRow): StoredGameSession | null {
 if (!isKind(row.kind)) return null;
 try { return { sessionId:row.session_id,guildId:row.guild_id,userId:row.user_id,kind:row.kind,state:JSON.parse(row.state_json) as unknown,expiresAt:row.expires_at,updatedAt:row.updated_at }; }
 catch { return null; }
}

export function createGameSessionRepository(database: Database) {
 function save(input: Omit<StoredGameSession,"updatedAt">, now = Date.now()): void {
  if (!input.sessionId || input.sessionId.length > 128 || !input.guildId || !input.userId || !isKind(input.kind) || !Number.isSafeInteger(input.expiresAt) || input.expiresAt <= now)
   throw new TypeError("Invalid game session metadata.");
  const stateJson = JSON.stringify(input.state);
  if (typeof stateJson !== "string" || Buffer.byteLength(stateJson,"utf8") > MAX_STATE_BYTES) throw new TypeError("Game session state is invalid or too large.");
  database.transaction(() => {
   database.query("INSERT INTO guild_settings(guild_id) VALUES (?) ON CONFLICT(guild_id) DO NOTHING").run(input.guildId);
   database.query("INSERT INTO game_sessions(session_id,guild_id,user_id,kind,state_json,expires_at,updated_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(session_id) DO UPDATE SET guild_id=excluded.guild_id,user_id=excluded.user_id,kind=excluded.kind,state_json=excluded.state_json,expires_at=excluded.expires_at,updated_at=excluded.updated_at")
    .run(input.sessionId,input.guildId,input.userId,input.kind,stateJson,input.expiresAt,now);
  })();
 }
 function get(sessionId: string, now = Date.now()): StoredGameSession | null {
  const row = database.query<SessionRow,"[string]">("SELECT * FROM game_sessions WHERE session_id=?").get(sessionId);
  if (!row) return null;
  if (row.expires_at <= now) { remove(sessionId); return null; }
  const decoded = decode(row);
  if (!decoded) { remove(sessionId); return null; }
  return decoded;
 }
 function list(kinds?: readonly GameSessionKind[], now = Date.now()): StoredGameSession[] {
  database.query("DELETE FROM game_sessions WHERE expires_at<=?").run(now);
  const rows = kinds?.length
   ? database.query<SessionRow,"string[]">("SELECT * FROM game_sessions WHERE kind IN ("+kinds.map(()=>"?").join(",")+") AND expires_at>?").all(...kinds,now)
   : database.query<SessionRow,"[number]">("SELECT * FROM game_sessions WHERE expires_at>?").all(now);
  const valid: StoredGameSession[] = [];
  for (const row of rows) { const decoded=decode(row); if (decoded) valid.push(decoded); else remove(row.session_id); }
  return valid;
 }
 function remove(sessionId: string): void { database.query("DELETE FROM game_sessions WHERE session_id=?").run(sessionId); }
 function removeKinds(kinds: readonly GameSessionKind[]): void {
  if (!kinds.length) return;
  database.query("DELETE FROM game_sessions WHERE kind IN ("+kinds.map(()=>"?").join(",")+")").run(...kinds);
 }
 function prune(now = Date.now()): number { return database.query("DELETE FROM game_sessions WHERE expires_at<=?").run(now).changes; }
 return { save, get, list, remove, removeKinds, prune };
}
