UPDATE modmail_tickets
SET status='closed', closed_at=CURRENT_TIMESTAMP
WHERE status='open'
  AND id NOT IN (
    SELECT MAX(id) FROM modmail_tickets
    WHERE status='open'
    GROUP BY guild_id, user_id
  );
CREATE UNIQUE INDEX IF NOT EXISTS idx_modmail_single_open_ticket
ON modmail_tickets(guild_id, user_id)
WHERE status='open';
CREATE UNIQUE INDEX IF NOT EXISTS idx_modmail_unique_channel
ON modmail_tickets(channel_id)
WHERE channel_id IS NOT NULL;
