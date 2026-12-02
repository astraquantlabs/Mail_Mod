# Owner setup checklist (do this after the Go implementation is ready)

This file is for the repository owner. Do not put credentials into GitHub or send them in chat.

## 1. Supabase project

1. Create a Supabase project and keep project access private.
2. In Authentication > Sign In / Providers, enable Discord.
3. Configure the Discord OAuth client ID and client secret in Supabase's Discord provider settings.
4. In the Discord Developer Portal, register Supabase's provider callback URL: https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback.
5. In Supabase Authentication > URL Configuration, allow the dashboard callback URL: https://YOUR-DASHBOARD-HOST/auth/callback.
6. Ensure the Discord provider requests the `identify` and `guilds` scopes. The dashboard needs the user's Discord guild list and permission bitfields to discover manageable servers.
7. Apply the SQL migrations in `supabase/migrations/` in filename order using the Supabase CLI or SQL Editor. This includes `202612020004_moderation_cases.sql`, which creates the durable, guild-scoped moderation case table. Do not skip migrations or apply the same migration twice manually.
8. After the first successful dashboard login, find that user's UUID in Authentication > Users and insert it into `public.global_owners`:
   `insert into public.global_owners(user_id) values ('YOUR_AUTH_USER_UUID');`
   Replace the placeholder with your actual Supabase Auth user UUID. Do not commit the real UUID to source control.

## 2. Runtime environment

Copy `.env.example` to `.env` for local development, or configure the same variables in the hosting provider's secret settings.

Required values include:
- Discord bot token, application ID, global owner Discord user ID, and official owner guild ID.
- Supabase project URL, publishable key, and PostgreSQL connection URL.
- Independent random `SESSION_SECRET` and `CSRF_SECRET` values (at least 32 characters each).
- Production dashboard URL, HTTPS cookie setting, and trusted origin configuration.

Never commit `.env`. If a secret is exposed, rotate it at its provider.

## 3. Discord application

1. Enable the privileged Gateway intents required by the ported features (Message Content, Server Members, and the relevant moderation/audit-log access).
2. Register the exact Supabase callback URL only where the provider setup requires it; the Discord provider's OAuth callback is managed by Supabase.
3. The bot must be invited only after the owner approval flow has been implemented and tested.

## 4. Final manual tests (do not skip)

- Sign in with the intended Discord account.
- Confirm the global owner dashboard is visible only to the configured owner.
- Sign in with a separate test account and verify it cannot open owner pages.
- Use two test Discord servers and verify each server's settings remain isolated.
- Change a setting in Server A and confirm Server B is unchanged.
- Remove a user's Manage Server permission in Discord, refresh the dashboard, and confirm access is revoked.
- Verify the bot leaves an unapproved guild and stays in an approved guild.
- Test all commands, permissions, embeds, moderation safeguards, and runner limits before production.

Do not deploy until automated and manual tests pass.
