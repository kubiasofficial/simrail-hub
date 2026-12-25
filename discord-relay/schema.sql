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
