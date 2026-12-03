CREATE TABLE IF NOT EXISTS modmail_feedback(
 ticket_id INTEGER PRIMARY KEY,
 guild_id TEXT NOT NULL,
 user_id TEXT NOT NULL,
 rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(ticket_id) REFERENCES modmail_tickets(id) ON DELETE CASCADE,
 FOREIGN KEY(guild_id) REFERENCES guild_settings(guild_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_modmail_feedback_guild ON modmail_feedback(guild_id,created_at);
