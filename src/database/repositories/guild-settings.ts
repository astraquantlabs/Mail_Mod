import { db } from "../connection";
export interface GuildSettings {
  guildId: string; prefix: string; staffRoleId: string | null; modLogChannelId: string | null;
  modmailCategoryId: string | null; modmailLogChannelId: string | null; honeypotChannelId: string | null;
  automodEnabled: boolean; securityMode: string; config: Record<string, unknown>;
}
type Row = { guild_id: string; prefix: string; staff_role_id: string | null; mod_log_channel_id: string | null;
  modmail_category_id: string | null; modmail_log_channel_id: string | null; honeypot_channel_id: string | null;
  automod_enabled: number; security_mode: string; config_json: string };
const select = db.query<Row, [string]>("SELECT * FROM guild_settings WHERE guild_id = ?");
export function ensureGuild(guildId: string): void { db.query("INSERT INTO guild_settings(guild_id) VALUES (?) ON CONFLICT(guild_id) DO NOTHING").run(guildId); }
export function getGuildSettings(guildId: string): GuildSettings {
  ensureGuild(guildId); const row = select.get(guildId); if (!row) throw new Error("Guild settings could not be initialized");
  return { guildId: row.guild_id, prefix: row.prefix, staffRoleId: row.staff_role_id, modLogChannelId: row.mod_log_channel_id,
    modmailCategoryId: row.modmail_category_id, modmailLogChannelId: row.modmail_log_channel_id, honeypotChannelId: row.honeypot_channel_id,
    automodEnabled: row.automod_enabled === 1, securityMode: row.security_mode, config: JSON.parse(row.config_json) as Record<string, unknown> };
}
export function setPrefix(guildId: string, prefix: string): void { ensureGuild(guildId); db.query("UPDATE guild_settings SET prefix=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=?").run(prefix,guildId); }
export function setHoneypotChannel(guildId: string, channelId: string | null): void { ensureGuild(guildId); db.query("UPDATE guild_settings SET honeypot_channel_id=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=?").run(channelId,guildId); }
export function setStaffRole(guildId: string, roleId: string | null): void { ensureGuild(guildId); db.query("UPDATE guild_settings SET staff_role_id=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=?").run(roleId,guildId); }
export function setModmailCategory(guildId: string, channelId: string | null): void { ensureGuild(guildId); db.query("UPDATE guild_settings SET modmail_category_id=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=?").run(channelId,guildId); }
export function setModLogChannel(guildId: string, channelId: string | null): void { ensureGuild(guildId); db.query("UPDATE guild_settings SET mod_log_channel_id=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=?").run(channelId,guildId); }
export function setAutomodEnabled(guildId: string, enabled: boolean): void { ensureGuild(guildId); db.query("UPDATE guild_settings SET automod_enabled=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=?").run(enabled?1:0,guildId); }
export function updateGuildConfig(guildId: string, update: Record<string, unknown>): void {
 const current=getGuildSettings(guildId); db.query("UPDATE guild_settings SET config_json=?,updated_at=CURRENT_TIMESTAMP WHERE guild_id=?").run(JSON.stringify({...current.config,...update}),guildId);
}
