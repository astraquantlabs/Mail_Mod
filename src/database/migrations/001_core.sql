CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS guild_settings (
 guild_id TEXT PRIMARY KEY, prefix TEXT NOT NULL DEFAULT '!', staff_role_id TEXT,
 mod_log_channel_id TEXT, modmail_category_id TEXT, modmail_log_channel_id TEXT, honeypot_channel_id TEXT,
 automod_enabled INTEGER NOT NULL DEFAULT 1 CHECK (automod_enabled IN (0,1)),
 security_mode TEXT NOT NULL DEFAULT 'balanced', config_json TEXT NOT NULL DEFAULT '{}',
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS user_preferences (user_id TEXT PRIMARY KEY, language TEXT NOT NULL DEFAULT 'en', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS moderation_cases (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, target_user_id TEXT NOT NULL,
 moderator_user_id TEXT NOT NULL, action TEXT NOT NULL, reason TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (guild_id) REFERENCES guild_settings(guild_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_cases_guild_target ON moderation_cases(guild_id,target_user_id,id DESC);
CREATE TABLE IF NOT EXISTS security_events (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, actor_user_id TEXT, target_id TEXT,
 event_type TEXT NOT NULL, outcome TEXT NOT NULL, details TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (guild_id) REFERENCES guild_settings(guild_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_security_guild_created ON security_events(guild_id,created_at DESC);
CREATE TABLE IF NOT EXISTS allowlists (
 guild_id TEXT NOT NULL, kind TEXT NOT NULL, value TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (guild_id,kind,value), FOREIGN KEY (guild_id) REFERENCES guild_settings(guild_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS modmail_tickets (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, user_id TEXT NOT NULL, channel_id TEXT,
 status TEXT NOT NULL DEFAULT 'open', category TEXT NOT NULL DEFAULT 'general', claimed_by TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, closed_at TEXT,
 FOREIGN KEY (guild_id) REFERENCES guild_settings(guild_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_modmail_user_status ON modmail_tickets(guild_id,user_id,status);
CREATE TABLE IF NOT EXISTS modmail_messages (
 id INTEGER PRIMARY KEY AUTOINCREMENT, ticket_id INTEGER NOT NULL, author_id TEXT NOT NULL,
 direction TEXT NOT NULL, content TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (ticket_id) REFERENCES modmail_tickets(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS game_stats (
 guild_id TEXT NOT NULL, user_id TEXT NOT NULL, game TEXT NOT NULL, wins INTEGER NOT NULL DEFAULT 0,
 losses INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (guild_id,user_id,game),
 FOREIGN KEY (guild_id) REFERENCES guild_settings(guild_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS snowball_stats (
 guild_id TEXT NOT NULL, user_id TEXT NOT NULL, coins INTEGER NOT NULL DEFAULT 0,
 collected INTEGER NOT NULL DEFAULT 0, hits INTEGER NOT NULL DEFAULT 0, misses INTEGER NOT NULL DEFAULT 0,
 upgrades_json TEXT NOT NULL DEFAULT '{}', PRIMARY KEY (guild_id,user_id),
 FOREIGN KEY (guild_id) REFERENCES guild_settings(guild_id) ON DELETE CASCADE
);
