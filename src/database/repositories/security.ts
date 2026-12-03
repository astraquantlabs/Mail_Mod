import { db } from "../connection";
import { ensureGuild } from "./guild-settings";

export function isAllowlisted(guildId: string, kind: string, value: string): boolean {
  return Boolean(db.query("SELECT 1 FROM allowlists WHERE guild_id = ? AND kind = ? AND value = ?").get(guildId, kind, value));
}
export function addAllowlistEntry(guildId: string, kind: string, value: string): void {
  ensureGuild(guildId);
  db.query("INSERT INTO allowlists(guild_id,kind,value) VALUES (?,?,?) ON CONFLICT(guild_id,kind,value) DO NOTHING").run(guildId, kind, value);
}
export function removeAllowlistEntry(guildId: string, kind: string, value: string): void {
  db.query("DELETE FROM allowlists WHERE guild_id = ? AND kind = ? AND value = ?").run(guildId, kind, value);
}
export function countAllowlistEntries(guildId: string, kind: string): number {
  const row = db.query<{ count: number }, [string, string]>("SELECT COUNT(*) AS count FROM allowlists WHERE guild_id = ? AND kind = ?").get(guildId, kind);
  return row?.count ?? 0;
}
export function recordSecurityEvent(input: {
  guildId: string; actorId: string; targetId: string; eventType: string; outcome: string; details: string;
}): void {
  ensureGuild(input.guildId);
  db.query(
    "INSERT INTO security_events(guild_id,actor_user_id,target_id,event_type,outcome,details) VALUES (?,?,?,?,?,?)"
  ).run(input.guildId, input.actorId, input.targetId, input.eventType, input.outcome, input.details.slice(0, 1500));
}
