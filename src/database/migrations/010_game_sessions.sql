CREATE TABLE IF NOT EXISTS game_sessions (
 session_id TEXT PRIMARY KEY,
 guild_id TEXT NOT NULL,
 user_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK (kind IN ('tictactoe','connect4','trivia','hangman','wordle','minesweeper','blackjack','pvp_tictactoe','pvp_connect4')),
 state_json TEXT NOT NULL,
 expires_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_game_sessions_expiry ON game_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_game_sessions_guild_user ON game_sessions(guild_id,user_id);
