-- Repair installations whose migration history exists but whose required
-- tables are missing. CREATE TABLE IF NOT EXISTS preserves existing data.
CREATE TABLE IF NOT EXISTS guild_settings (
  guild_id TEXT PRIMARY KEY,
  prefix TEXT NOT NULL DEFAULT '!',
  staff_role_id TEXT,
  mod_log_channel_id TEXT,
  modmail_category_id TEXT,
  modmail_log_channel_id TEXT,
  honeypot_channel_id TEXT,
  automod_enabled INTEGER NOT NULL DEFAULT 1 CHECK (automod_enabled IN (0, 1)),
  security_mode TEXT NOT NULL DEFAULT 'balanced',
  config_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  modmail_retention_days INTEGER NOT NULL DEFAULT 90 CHECK (modmail_retention_days BETWEEN 30 AND 365)
);

CREATE TABLE IF NOT EXISTS game_sessions (
  session_id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN (
    'tictactoe', 'connect4', 'trivia', 'hangman', 'wordle',
    'minesweeper', 'blackjack', 'pvp_tictactoe', 'pvp_connect4'
  )),
  state_json TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_game_sessions_expiry ON game_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_game_sessions_guild_user ON game_sessions(guild_id, user_id);
