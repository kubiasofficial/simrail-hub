# Steam accounts — isolated public and TEST deployments

Public release 0.8.6 was authorized by the user. Public service: https://simrail-hub-accounts.suslik-kuba.workers.dev with its own D1 database and signing secret. TEST stays at https://simrail-hub-accounts-test.suslik-kuba.workers.dev. Never reuse the community relay or TEST database for public accounts. Both deploy on the user-confirmed Workers Free plan, without billing changes.

## Implemented flow

1. The Electron main process POSTs `/v1/steam/start` with its random installation ID.
2. The worker stores a hash of a private polling secret and a ten-minute random state. Only the official `https://steamcommunity.com/openid/login` URL is opened in the external browser.
3. `/steam/callback` checks the exact provider, signed return URL, claimed identity, signed fields, fresh nonce, duplicate parameters, and verifies the assertion directly with Steam (`check_authentication`). State and nonce are single-use. No password or Steam web API key is requested.
4. The launcher polls using its private secret. A 30-day opaque device-bound token is stored only in Electron safeStorage-encrypted SQLite. It is never exposed through preload or renderer status. Expiry requires a new Steam confirmation.
5. A public Steam profile XML lookup supplies a nickname/avatar when available. This is metadata only; OpenID supplies identity. Private/unavailable metadata falls back to the verified SteamID.

Reference: https://partner.steamgames.com/doc/features/auth#website

## Verified recordings

Confirmed takeover in either channel starts a candidate trip using the local journal UUID. The backend independently fetches the **fixed official SimRail endpoint** and matches `ControlledBySteamID` and `RunId`. Arbitrary desktop-supplied time, identity, kilometres, station names or delay never enter rankings.

A heartbeat every 60 seconds credits only intervals 45–90 seconds between two confirmed samples of the same run and Steam driver. Ownership changes end recording. API failures, missing ownership, stale cached responses, long gaps and implausible jumps earn no time/distance. Positions overwrite the previous point; full location tracks are not stored. Haversine chords are explicitly approximate, not track kilometres. Sampling cannot prove uninterrupted ownership between snapshots; it is not anti-cheat telemetry.

Only one active record per Steam account across all PCs. Atomic D1 batches compare-and-swap the last observation and update daily totals together, avoiding duplicate concurrent heartbeats and partial aggregates. Logout/abandon closes without adding time. A scheduled cleanup marks abandoned records interrupted.

Statistics include server-observed time, approximate distance and the latest 50 records. **No historical Steam/SimRail trip import, full-route completion, punctuality score or achievements are claimed.** Those need additional reliable evidence and are future work.

Ranking is opt-in (private by default), top 50 by confirmed time, last 7 / 30 UTC calendar days or all time. Hiding the profile removes it immediately. Public ranking consent explicitly includes SteamID, nickname, avatar and time. The existing local followed-train history stays local and separate. Discord messages remain the existing voluntary journal, not an automatically verified Steam identity announcement.

## Free-tier safeguards

No paid dependencies or billing changes. Application caps: 12,000 account requests/day globally, 300 new logins/day, 500 starts/day, 5,000 verified samples/day; per-IP and account rate limits. Responses and request bodies bounded, API samples optionally cached 15 seconds, profile UI refresh bounded, history and ranking limited to 50 records. Reaching limits returns 429; no automatic upgrade. These safeguards do not guarantee unlimited free capacity or a specific user count. Review actual D1 query/write usage before a public release.

Cloudflare limits: https://developers.cloudflare.com/workers/platform/limits/ and https://developers.cloudflare.com/d1/platform/limits/

## Activation after approval

Use a **new channel-specific D1 database** with `schema.sql`, a new `SIGNING_SECRET` and a separate Worker named `simrail-hub-accounts-test` or `simrail-hub-accounts`. Never use the community Discord database or signing secret. The Worker requires explicit `ENABLED="test"` or `ENABLED="public"`; unknown values fail closed. Each deployment binds a separate database and signing secret. Keep account_id/database_id/secret in local deployment configuration. Add the daily scheduled cleanup (e.g. `23 3 * * *`). No frontend hosting, CORS or public Firebase site is required.

The TEST launcher reads `C:/Users/PC/Desktop/simrail-hub/.local-config/steam-test.json` containing `{ "endpoint": "https://<approved-test-worker>.workers.dev" }`. No secret belongs in this file. Without that file it shows an explicit awaiting-activation message and does not contact an account service. Public builds use the pinned public account endpoint and ignore local TEST configuration. Fixture builds remain offline.

Before activation, run unit/integration tests and UI tests locally. Afterwards a real external-browser Steam login, Steam Guard if requested, an actual owned train API match, logout, restart and second-PC checks are still required. Simulated assertions in tests do not replace a real Steam user signing in.


## Worker outbound fetch compatibility

All outbound requests use `redirect: manual`. Cloudflare Workers does not implement `redirect: error` and throws before contacting the server. OpenID verification rejects non-2xx responses and never forwards the signed payload to a redirect target. The test fetch adapter models this runtime restriction, and the local workerd fixture constructs a real Request before mocking the provider. Current regression suite: 323 passing tests, including 25 account tests. A live synthetic assertion verified network contact with Steam and was correctly rejected as invalid. User authentication still requires a fresh real Steam login.
