ALTER TABLE guild_settings ADD COLUMN modmail_retention_days INTEGER NOT NULL DEFAULT 90 CHECK(modmail_retention_days BETWEEN 30 AND 365);
