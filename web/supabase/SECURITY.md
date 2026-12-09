# Supabase sharing setup

Live sharing uses a public Edge Function with separate 256-bit reader and writer capability tokens. The reader token is kept in the URL fragment, so browsers do not send it to the static host or as a referrer. The database stores only SHA-256 token hashes and has no direct grants for `anon` or `authenticated`. Shares expire after eight hours; the host can revoke them while the page is open.

The Edge Function validates the project API key, exact configured origins, request shape and size, capability role, session expiry, and per-IP rate limits. Its service-role key is used only inside the Edge Function runtime. Do not put that key in `web/.env.local`, frontend hosting variables, source maps, or the repository.

## Configure

1. Put the project URL and publishable/anon key in `web/.env.local` using `web/.env.example` as a template. These values are public client configuration; never use the service-role key here.
2. Link the Supabase CLI to project `lblcwtlekgkzgsbagqky` and apply the migration in `migrations/`.
3. Configure `APP_ORIGINS` as a comma-separated exact origin allowlist, including the production app origin and any staging origin that is intentionally enabled.
4. Set a random, private `RATE_LIMIT_HMAC_KEY` in Edge Function secrets. Do not reuse the anon key. The function also needs the platform-provided `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_ANON_KEY` or `SUPABASE_PUBLISHABLE_KEY` values.
5. Deploy `live-match-share` and keep JWT verification disabled only for this function. The handler validates the public API key and each reader/writer capability itself; all other functions should keep their normal JWT policy.
6. Confirm the migration leaves direct `anon`/`authenticated` access denied. Test creating, reading, updating, expiry, revocation, rate limiting, and origin rejection in staging before production.

The SQL rate limiter is atomic per keyed client address and action. Deploy behind Supabase's trusted ingress and confirm the forwarded client-IP header is supplied by that ingress; never trust a client-provided forwarding header at another proxy. Add gateway/WAF limits for additional protection.

Readers poll every two seconds, so updates are near-live rather than WebSocket push. If the host closes the tab, the last snapshot remains readable until expiry; the reader token cannot update or revoke it.