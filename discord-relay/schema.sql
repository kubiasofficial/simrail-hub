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

CREATE TABLE IF NOT EXISTS discord_community (
 discord_id TEXT PRIMARY KEY, verified_at INTEGER NOT NULL DEFAULT 0,
 visible INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS discord_community_visible ON discord_community(visible,verified_at);

CREATE TABLE IF NOT EXISTS discord_friends (
 a TEXT NOT NULL, b TEXT NOT NULL, requested_by TEXT NOT NULL, accepted INTEGER NOT NULL DEFAULT 0,
 created INTEGER NOT NULL, PRIMARY KEY(a,b),
 CHECK(a<b AND requested_by IN (a,b) AND accepted IN (0,1))
);
CREATE INDEX IF NOT EXISTS discord_friends_b ON discord_friends(b);
CREATE TABLE IF NOT EXISTS discord_ride_groups (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL UNIQUE, created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS discord_ride_members (
 group_id TEXT NOT NULL REFERENCES discord_ride_groups(id) ON DELETE CASCADE,
 discord_id TEXT PRIMARY KEY, accepted INTEGER NOT NULL CHECK(accepted IN (0,1))
);
CREATE INDEX IF NOT EXISTS discord_ride_members_group ON discord_ride_members(group_id);

CREATE TABLE IF NOT EXISTS discord_ride_plans (
 group_id TEXT PRIMARY KEY REFERENCES discord_ride_groups(id) ON DELETE CASCADE,
 plan TEXT NOT NULL, created INTEGER NOT NULL
);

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

CREATE TABLE IF NOT EXISTS career_achievements (
 discord_id TEXT NOT NULL REFERENCES career_profiles(discord_id) ON DELETE CASCADE,
 achievement TEXT NOT NULL CHECK(achievement IN ('first-ride','100-km','1000-km','first-duty','signal-master','guardian','universal','master','legend')),
 unlocked INTEGER NOT NULL,
 run_id TEXT NOT NULL,
 PRIMARY KEY(discord_id,achievement)
);
