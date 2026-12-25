
CREATE TABLE IF NOT EXISTS career_profiles (
 discord_id TEXT PRIMARY KEY REFERENCES discord_profiles(discord_id) ON DELETE CASCADE, steam_id TEXT NOT NULL UNIQUE, created INTEGER NOT NULL,
 xp INTEGER NOT NULL DEFAULT 0, rides INTEGER NOT NULL DEFAULT 0, duties INTEGER NOT NULL DEFAULT 0,
 metres INTEGER NOT NULL DEFAULT 0, duty_seconds INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS career_runs (
 id TEXT PRIMARY KEY, discord_id TEXT NOT NULL REFERENCES career_profiles(discord_id) ON DELETE CASCADE, client TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('ride','duty')), server TEXT NOT NULL, target TEXT NOT NULL,
 run TEXT, started INTEGER NOT NULL, last_at INTEGER NOT NULL, verified INTEGER NOT NULL DEFAULT 1,
 lat REAL, lon REAL, seconds INTEGER NOT NULL DEFAULT 0, metres INTEGER NOT NULL DEFAULT 0,
 ended INTEGER, xp INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'active'
 CHECK(state IN ('active','ended','interrupted'))
);
CREATE UNIQUE INDEX IF NOT EXISTS career_one_active ON career_runs(discord_id) WHERE state='active';
CREATE INDEX IF NOT EXISTS career_history ON career_runs(discord_id,ended DESC);
