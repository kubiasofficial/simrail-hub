CREATE TABLE IF NOT EXISTS presence_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS presence_sessions_expiry ON presence_sessions(expires);
