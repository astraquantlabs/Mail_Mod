# Environment configuration

The Go application reads environment variables at startup. Locally, copy `.env.example` to `.env`; the application loads it automatically. Hosted deployments should inject values through the hosting provider's secret settings. `APP_ENV` accepts `development`, `test`, or `production`; `LOG_LEVEL` accepts `debug`, `info`, `warn`, or `error`.

## Deployment profile
- `DEPLOYMENT_PROFILE=programming` enables the programming and community command groups alongside shared moderation and AutoMod processing.
- `DEPLOYMENT_PROFILE=automod` omits programming/community commands while keeping shared moderation and AutoMod processing.

## Discord
- `DISCORD_TOKEN`: bot token (secret).
- `DISCORD_APPLICATION_ID`: application ID.
- `OWNER_DISCORD_ID`: global owner user ID.
- `OWNER_GUILD_ID`: official owner server ID, not the application channel.
- `APPLICATION_CHANNEL_ID`: application channel ID (`1574044677399912468`).
- `COMMAND_PREFIX`: prefix for prefix commands.

## Supabase
- `SUPABASE_URL`: project URL.
- `SUPABASE_PUBLISHABLE_KEY`: publishable key; it is not an authorization control.
- `SUPABASE_DB_URL`: server-only PostgreSQL connection string; set `sslmode=require`, `verify-ca`, or `verify-full`.

The current dashboard does not require a Supabase service-role key or a separate JWKS URL/issuer setting. Do not provision or expose a privileged key just to start this application.

Configure Discord as the Supabase Auth provider. The Discord OAuth client secret belongs in Supabase's provider configuration, not this repository. Supabase handles the provider callback. The app must validate Supabase-issued user tokens and enforce owner/guild authorization server-side.

## Dashboard security
- `SESSION_SECRET` and `CSRF_SECRET` must be distinct random secrets of at least 32 characters.
- `SESSION_COOKIE_SAME_SITE` accepts `lax`, `strict`, or `none`; `none` requires secure cookies.
- `ALLOWED_ORIGINS` must contain the dashboard origin in production; it is used by CSRF validation.
- Set `SESSION_COOKIE_SECURE=true` in production behind HTTPS.
- Set `PUBLIC_BASE_URL` and `ALLOWED_ORIGINS` to the real HTTPS dashboard origin in production.
- Never trust a guild ID or role sent by the browser without re-checking authorization.

## Code runner
The runner is a separate service. Never execute submitted code in the bot/dashboard process. Keep runner credentials empty until provisioned.

## Secrets
Never commit `.env`, tokens, OAuth secrets, database passwords, session secrets, or runner keys. Rotate any credential that is exposed. The Supabase secret key bypasses RLS and is highly privileged.

The current Go dashboard validates access tokens with Supabase Auth's `/auth/v1/user` endpoint. It does not need the Supabase service-role key or a separate JWKS URL/issuer in its runtime environment.
