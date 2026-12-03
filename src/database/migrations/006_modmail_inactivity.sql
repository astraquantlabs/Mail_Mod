ALTER TABLE modmail_tickets ADD COLUMN last_activity_at TEXT NOT NULL DEFAULT '';
ALTER TABLE modmail_tickets ADD COLUMN inactivity_warned_at TEXT;
UPDATE modmail_tickets SET last_activity_at=created_at WHERE last_activity_at='';
CREATE INDEX IF NOT EXISTS idx_modmail_activity ON modmail_tickets(status,last_activity_at);
