CREATE TABLE IF NOT EXISTS login_pending (
 code TEXT PRIMARY KEY, client TEXT NOT NULL, poll_hash TEXT NOT NULL,
 state TEXT NOT NULL UNIQUE, verifier TEXT NOT NULL, expires INTEGER NOT NULL,
 phase TEXT NOT NULL DEFAULT 'pending', discord_id TEXT
);
CREATE TABLE IF NOT EXISTS discord_profiles (
 discord_id TEXT PRIMARY KEY, hub_id TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
 avatar TEXT, created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS discord_sessions (
 client TEXT PRIMARY KEY, discord_id TEXT NOT NULL, token_hash TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS discord_rates (
 key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL
);
