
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
