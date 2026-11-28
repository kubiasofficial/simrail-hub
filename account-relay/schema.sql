-- Separate TEST database. Never apply to the public Discord database.
CREATE TABLE IF NOT EXISTS steam_pending(code TEXT PRIMARY KEY, client TEXT NOT NULL, poll_hash TEXT NOT NULL, state TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL, steam_id TEXT, approved INTEGER, consumed INTEGER NOT NULL DEFAULT 0, failure TEXT);
CREATE TABLE IF NOT EXISTS steam_nonces(nonce TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS steam_accounts(steam_id TEXT PRIMARY KEY, name TEXT NOT NULL, avatar TEXT, public INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS steam_sessions(client TEXT PRIMARY KEY, steam_id TEXT NOT NULL, token_hash TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS steam_trips(id TEXT PRIMARY KEY, steam_id TEXT NOT NULL, client TEXT NOT NULL, server TEXT NOT NULL, number TEXT NOT NULL, run TEXT NOT NULL, origin TEXT NOT NULL, destination TEXT NOT NULL, started INTEGER NOT NULL, ended INTEGER, last_at INTEGER NOT NULL, lat REAL, lon REAL, seconds INTEGER NOT NULL DEFAULT 0, metres REAL NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'active');
CREATE UNIQUE INDEX IF NOT EXISTS steam_one_active ON steam_trips(steam_id) WHERE state='active';
CREATE INDEX IF NOT EXISTS steam_history ON steam_trips(steam_id,started DESC);
CREATE TABLE IF NOT EXISTS steam_daily(steam_id TEXT NOT NULL, day TEXT NOT NULL, seconds INTEGER NOT NULL DEFAULT 0, metres REAL NOT NULL DEFAULT 0, PRIMARY KEY(steam_id,day));
CREATE TABLE IF NOT EXISTS steam_rates(key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL);
