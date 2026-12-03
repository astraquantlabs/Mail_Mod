CREATE TABLE IF NOT EXISTS modmail_snippets(
 guild_id TEXT NOT NULL,
 name TEXT NOT NULL,
 content TEXT NOT NULL,
 created_by TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(guild_id,name),
 FOREIGN KEY(guild_id) REFERENCES guild_settings(guild_id) ON DELETE CASCADE
);
