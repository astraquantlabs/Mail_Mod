# Environment configuration

The private Go edition uses environment variables for runtime configuration.

## Local setup

1. Copy `.env.example` to `.env`.
2. Replace every `replace_*` and `YOUR_*` placeholder with the real value from the relevant provider.
3. Keep `.env` on the host only. It is ignored by Git.
4. Never paste bot tokens, OAuth client secrets, database passwords, Supabase secret keys, session secrets, or runner API keys into issues, commits, screenshots, or chat messages.
5. If a secret is exposed, rotate it with its provider immediately.

## Discord

- `DISCORD_TOKEN`: bot token from the Discord Developer Portal.
- `DISCORD_APPLICATION_ID`: Discord application ID.
- `OWNER_DISCORD_ID`: the single global owner account ID.
- `OWNER_GUILD_ID`: the official owner/support server ID. This is not the application channel ID.
- `APPLICATION_CHANNEL_ID`: fixed application channel ID used by the invite-request workflow.
- `COMMAND_PREFIX`: command prefix.

The Discord OAuth provider's client ID and client secret are configured in Supabase Authentication > Providers > Discord. Supabase owns the provider callback. The dashboard's public callback/redirect URLs must also be allowlisted in Supabase Auth URL Configuration. Do not implement a second independent Discord login flow unless the architecture is deliberately changed.

## Supabase

- `SUPABASE_URL`: project URL.
- `SUPABASE_PUBLISHABLE_KEY`: publishable project key. It is not a substitute for authorization or RLS.
- `SUPABASE_SECRET_KEY`: server-only privileged key. Never expose it to browsers. Its use bypasses normal RLS protections; ordinary user-scoped data access must use the user's verified access token so RLS can enforce tenant boundaries.
- `SUPABASE_JWKS_URL` and `SUPABASE_JWT_ISSUER`: values used to verify Supabase-issued access tokens.
- `SUPABASE_DB_URL`: server-only PostgreSQL connection string. Treat its password as a secret. Require TLS.

Do not commit any real value. The actual database role strategy, JWT verification, RLS policies, and connection handling must be implemented and tested before production use.

## Dashboard security

- `SESSION_SECRET` and `CSRF_SECRET` must be distinct, randomly generated secrets of at least 32 bytes.
- Set `SESSION_COOKIE_SECURE=true` when served over HTTPS.
- Set `PUBLIC_BASE_URL` and `ALLOWED_ORIGINS` to the real HTTPS dashboard origin(s) in production.
- Configure `TRUSTED_PROXY_CIDRS` only for reverse proxies you control. Leave empty if the application is directly exposed.
- Never trust a guild ID or permission claim supplied only by the browser. Re-check the authenticated user's authorization for every guild-scoped operation.

## Code runner

The runner is a separate isolated service. Keep its URL and API key empty until it exists. Do not execute user-submitted code inside the Discord bot or dashboard process.

## Production checklist

- Use a secrets manager or hosting-provider environment settings rather than uploading `.env`.
- Rotate any credential that was ever committed or shared.
- Restrict access to the Supabase project and hosting environment.
- Enable and test RLS on every tenant-scoped table.
- Use least-privilege database access and fail closed when authorization or storage is unavailable.
- Confirm logs never print environment values, access tokens, cookies, or database connection strings.
