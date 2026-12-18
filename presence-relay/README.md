# Launcher presence relay

Dedicated Worker for anonymous launcher sessions. Use a separate D1 database and apply `schema.sql` before deployment. Copy `wrangler.example.jsonc` to a local Wrangler config and set the new database ID. The client expects `https://simrail-hub-presence.suslik-kuba.workers.dev/v1/presence`.

The endpoint accepts only a random session UUID. The database holds only that ID and its expiry. IDs stop contributing after three minutes and a scheduled job removes expired rows. The incoming IP is used only as a key for Cloudflare's rate limiter. No Discord, account, train, or server identifiers are required. The count measures participating launcher sessions, and public unauthenticated heartbeats are approximate.
