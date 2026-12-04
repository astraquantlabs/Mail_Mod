import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { createGameSessionRepository } from "../src/modules/games/session-store-core";

function createDatabase(): Database {
 const database=new Database(":memory:",{strict:true});
 database.exec("CREATE TABLE guild_settings(guild_id TEXT PRIMARY KEY)");
 database.exec("CREATE TABLE game_sessions(session_id TEXT PRIMARY KEY,guild_id TEXT NOT NULL,user_id TEXT NOT NULL,kind TEXT NOT NULL,state_json TEXT NOT NULL,expires_at INTEGER NOT NULL,updated_at INTEGER NOT NULL)");
 return database;
}

describe("persistent game session repository",()=>{
 test("a new repository instance can restore a session written by the previous instance",()=>{
  const database=createDatabase();
  try {
   const first=createGameSessionRepository(database);
   first.save({sessionId:"guild:user",guildId:"guild",userId:"user",kind:"connect4",state:{board:[[null,"R"]],turn:"user"},expiresAt:20_000},10_000);
   const afterRestart=createGameSessionRepository(database);
   expect(afterRestart.get("guild:user",10_001)?.state).toEqual({board:[[null,"R"]],turn:"user"});
  } finally { database.close(); }
 });
 test("upsert replaces the state and expiry atomically",()=>{
  const database=createDatabase();
  try {
   const repository=createGameSessionRepository(database);
   repository.save({sessionId:"session",guildId:"g",userId:"u",kind:"trivia",state:{step:1},expiresAt:20_000},10_000);
   repository.save({sessionId:"session",guildId:"g",userId:"u",kind:"trivia",state:{step:2},expiresAt:30_000},11_000);
   expect(repository.get("session",11_001)?.state).toEqual({step:2});
   expect(repository.get("session",11_001)?.expiresAt).toBe(30_000);
  } finally { database.close(); }
 });
 test("expired sessions are removed instead of restored",()=>{
  const database=createDatabase();
  try {
   const repository=createGameSessionRepository(database);
   repository.save({sessionId:"expired",guildId:"g",userId:"u",kind:"hangman",state:{word:"test"},expiresAt:100},10);
   expect(repository.get("expired",100)).toBeNull();
   expect(repository.list(undefined,100)).toHaveLength(0);
  } finally { database.close(); }
 });
 test("rejects unsupported kinds, expired metadata, and oversized state",()=>{
  const database=createDatabase();
  try {
   const repository=createGameSessionRepository(database);
   expect(()=>repository.save({sessionId:"bad",guildId:"g",userId:"u",kind:"unknown" as "trivia",state:{},expiresAt:20},10)).toThrow();
   expect(()=>repository.save({sessionId:"expired",guildId:"g",userId:"u",kind:"trivia",state:{},expiresAt:10},10)).toThrow();
   expect(()=>repository.save({sessionId:"large",guildId:"g",userId:"u",kind:"trivia",state:{text:"x".repeat(33_000)},expiresAt:20},10)).toThrow();
  } finally { database.close(); }
 });
 test("prunes only expired sessions",()=>{
  const database=createDatabase();
  try {
   const repository=createGameSessionRepository(database);
   repository.save({sessionId:"old",guildId:"g",userId:"u",kind:"wordle",state:{},expiresAt:100},1);
   repository.save({sessionId:"new",guildId:"g",userId:"u",kind:"wordle",state:{},expiresAt:200},1);
   expect(repository.prune(100)).toBe(1);
   expect(repository.list(undefined,100).map(item=>item.sessionId)).toEqual(["new"]);
  } finally { database.close(); }
 });
});
