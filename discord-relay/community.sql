CREATE TABLE IF NOT EXISTS discord_community (
 discord_id TEXT PRIMARY KEY, verified_at INTEGER NOT NULL DEFAULT 0,
 visible INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS discord_community_visible ON discord_community(visible,verified_at);