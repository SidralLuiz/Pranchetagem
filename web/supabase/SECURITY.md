# Supabase sharing setup

## Authentication and profiles

The app supports email/password sign-in for existing email accounts and username/password accounts created without an email. Username accounts use a reserved `.invalid` address internally until the user associates a real email from the profile page. The placeholder is not a contact address; password recovery is unavailable until a real email is associated and confirmed. Usernames are unique, normalized to lowercase, and spaces become periods.

Apply `migrations/202612090001_auth_profiles.sql`, `migrations/202612110001_username_auth.sql`, `migrations/202612120001_username_auth_profile_update.sql`, and `migrations/202612120002_profiles_pro_flag.sql` before deploying the username-auth function. The migrations create one profile row per auth user, enable RLS, and grant authenticated users access only to their own profile. The username update permission is restricted to the server-side service role; the `is_pro` flag defaults to false and is not writable by app users. Set it manually as an administrator after confirming the account is authorized for Pro. Deleting a Supabase Auth user cascades to that user's profile.

The public `username-auth` Edge Function creates accounts through the Supabase Auth Admin API and signs in by looking up the current Auth email for a username. It initially creates the Auth user with a temporary `.invalid` address, then updates the email and username after the Auth insert trigger has run; this avoids trusting client-controlled metadata as an administrative marker. The profile treats both `accounts.pranchetagem.invalid` and `bootstrap.pranchetagem.invalid` as unlinked addresses. The function validates the exact app origin and public API key, applies per-IP/per-username rate limits, and returns only session tokens. It accepts Supabase's legacy `SUPABASE_SERVICE_ROLE_KEY`/`SUPABASE_ANON_KEY` environment variables and the newer `SUPABASE_SECRET_KEYS`/`SUPABASE_PUBLISHABLE_KEYS` maps. Its service-role key is used only inside the Edge Function. It is the only auth function with JWT verification disabled; do not expose the service-role key to the browser.

Username accounts can associate a real email in the profile page. Supabase must send a confirmation to the new address; configure working SMTP before enabling this in production. Since the old placeholder address cannot receive mail, configure email-change confirmation to require the new address only, while keeping confirmation of that new address enabled. After confirmation, users can sign in with either their username or real email and can use email password recovery.

Configure the production and local app origins in Supabase Auth's allowed redirect URLs. Password recovery redirects to the app root; Supabase must allow that URL. Configure email confirmation and password policies in the Supabase Auth dashboard to match the product's signup policy.

The client verifies the current user with `auth.getUser()` before every profile read or write. The database RLS policies remain the enforcement boundary: client checks alone are not authorization. Never expose a service-role key to the browser.

Before release, test that user A can read/update their own profile, cannot read/update user B's profile, and that requests without a valid access token are denied. Also test signup with email confirmation enabled, sign-in, expired sessions, password reset and password update using the production redirect URL.

Live sharing uses a public Edge Function with separate 256-bit reader and writer capability tokens. The reader token is kept in the URL fragment, so browsers do not send it to the static host or as a referrer. The database stores only SHA-256 token hashes and has no direct grants for `anon` or `authenticated`. Shares expire after eight hours; the host can revoke them while the page is open.

The Edge Function validates the project API key, exact configured origins, request shape and size, capability role, session expiry, and per-IP rate limits. Its service-role key is used only inside the Edge Function runtime. Do not put that key in `web/.env.local`, frontend hosting variables, source maps, or the repository.

## Configure

1. Put the project URL and publishable/anon key in `web/.env.local` using `web/.env.example` as a template. These values are public client configuration; never use the service-role key here.
2. Link the Supabase CLI to project `lblcwtlekgkzgsbagqky` and apply all migrations in `migrations/` in order with `supabase db push`.
3. Configure `APP_ORIGINS` as a comma-separated exact origin allowlist, including the production app origin and any staging origin that is intentionally enabled.
4. Set a random, private `RATE_LIMIT_HMAC_KEY` of at least 32 characters in Edge Function secrets. Do not reuse the anon key. The functions also need the platform-provided `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_ANON_KEY` or `SUPABASE_PUBLISHABLE_KEY` values.
5. Deploy `username-auth` and `live-match-share` from this directory. `supabase/config.toml` disables JWT verification only for these public handlers; each validates its public API key, exact origins, and request permissions itself.
6. Confirm the migration leaves direct `anon` access denied for profiles and rate-limit data. Test username creation, username/email sign-in, email linking/confirmation, password recovery after linking, rate limiting, and origin rejection in staging before production.

The SQL rate limiter is atomic per keyed client address and action. Deploy behind Supabase's trusted ingress and confirm the forwarded client-IP header is supplied by that ingress; never trust a client-provided forwarding header at another proxy. Add gateway/WAF limits for additional protection.

Readers poll every two seconds, so updates are near-live rather than WebSocket push. If the host closes the tab, the last snapshot remains readable until expiry; the reader token cannot update or revoke it.