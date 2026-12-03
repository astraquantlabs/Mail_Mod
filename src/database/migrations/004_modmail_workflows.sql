CREATE TABLE IF NOT EXISTS modmail_blocks (
 guild_id TEXT NOT NULL,
 user_id TEXT NOT NULL,
 reason TEXT NOT NULL DEFAULT '',
 created_by TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(guild_id,user_id),
 FOREIGN KEY(guild_id) REFERENCES guild_settings(guild_id) ON DELETE CASCADE
);
ALTER TABLE modmail_tickets ADD COLUMN priority INTEGER NOT NULL DEFAULT 0 CHECK(priority BETWEEN 0 AND 2);
CREATE INDEX IF NOT EXISTS idx_modmail_priority ON modmail_tickets(guild_id,status,priority DESC,created_at);
