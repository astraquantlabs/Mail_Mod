CREATE TABLE IF NOT EXISTS translation_global_usage (
  day TEXT PRIMARY KEY,
  chars INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS translation_user_usage (
  day TEXT NOT NULL,
  user_id TEXT NOT NULL,
  chars INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, user_id)
);
