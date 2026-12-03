ALTER TABLE snowball_stats ADD COLUMN snowballs INTEGER NOT NULL DEFAULT 0;
ALTER TABLE snowball_stats ADD COLUMN last_collect_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE snowball_stats ADD COLUMN opted_out INTEGER NOT NULL DEFAULT 0 CHECK (opted_out IN (0,1));
CREATE INDEX IF NOT EXISTS idx_modmail_channel_status ON modmail_tickets(channel_id,status);
