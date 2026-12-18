# Launcher presence relay

Dedicated Worker for anonymous launcher sessions with a separate EU D1 database. The client uses `https://simrail-hub-presence.suslik-kuba.workers.dev/v1/presence`.

From this directory, initialize the configured database with
`wrangler d1 execute DB --remote --file schema.sql` and deploy with
`wrangler deploy`. The configuration contains resource identifiers only.

The endpoint accepts only a random session UUID. The database holds only that ID and its expiry. IDs stop contributing after three minutes and a scheduled job removes expired rows. The incoming IP is used only as a key for Cloudflare's rate limiter. No Discord, account, train, or server identifiers are required. The count measures participating launcher sessions, and public unauthenticated heartbeats are approximate.
