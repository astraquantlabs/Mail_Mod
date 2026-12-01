# Programming Bot — Private Hosted Edition

This repository contains the private, owner-operated edition of Programming Bot. It is separate from the public MIT-licensed self-hosted project.

## Product boundaries

- The public repository remains independently self-hostable by other communities.
- This private repository contains the centrally operated bot, owner-only control plane, and universal multi-server dashboard.
- Do not deploy this project unless the owner explicitly authorizes deployment.
- Do not publish private credentials, tokens, OAuth secrets, database URLs, or production configuration.

## Required product behavior

### Centralized bot and guild access
- One centrally operated Discord bot, owned and controlled by the repository owner.
- Guild installation is approval-only; no public install link.
- The owner can approve or deny applications from the private application channel.
- Each approved guild has isolated configuration and data boundaries.
- On an unauthorized guild join, the bot must reject access and leave promptly. Discord may permit a brief join event before the bot can enforce this.

### Application command
The owner-server-only command format is:

```text
!invite_request [server link] [server members] [server id]
```

A request posts applicant username, submitted member count, invite link, and guild ID to the configured private application channel, with Accept and Deny controls. The configured official owner guild ID—not a value supplied by the applicant—must guard command access. The owner user ID must authorize decisions. Submitted invite/member data is untrusted and must be validated; member counts should be checked against Discord after authorization where possible. Approval records are single-use, expire, and are audited.

Known private application channel ID: `1574044677399912468`.

The official owner guild ID and owner Discord user ID are deployment configuration values and must be supplied privately through environment variables. Never hardcode secrets or infer these IDs.

### Dashboard
- One universal dashboard for the owner to manage all approved guilds.
- Separate settings, policies, and configuration for every guild.
- Dashboard replaces setup/configuration commands; do not expose setup commands as the configuration path.
- Multi-page dashboard with more than five pages.
- Keep member-facing commands and staff-facing commands in separate help/dashboard sections, with balanced command counts per section.
- Owner-only central controls and audit visibility.

### Bot capabilities to preserve and improve
Start from the complete public Programming Bot source and preserve its existing modmail, moderation, automod, anti-nuke, raid protection, staff permissions, programming tools, community utilities, storage, and tests. Review each existing setup/configuration command and migrate its behavior into the dashboard before removing it. Do not silently drop features.

## Architecture and quality requirements
- Central API/control plane with authenticated Discord OAuth and owner authorization.
- Bot-to-control-plane communication must use authenticated outbound connections; do not require inbound ports on the bot host.
- Persistent database-backed guild registry, per-guild configuration, approval state, audit events, and revocation.
- Strict tenant isolation: every guild-scoped read/write is authorized against the selected guild and the owner's control-plane permissions.
- Secrets only in environment variables/secret manager; provide a safe `.env.example`.
- Automated tests for authorization, approval lifecycle, guild isolation, unauthorized guild joins, and existing bot regressions.
- Document local development, testing, and operational requirements.

## Current status
- The private Go implementation is underway on the go-port branch.
- Initial bot, dashboard, authentication, database, guild-isolation, and invitation foundations have been committed.
- The full Python feature port and production verification are not complete.
- No deployment has been authorized.

## Approved implementation architecture

- Go for the central Discord bot, dashboard backend, HTTP API, and background services.
- Go templates and server-rendered pages; no Node runtime is required.
- Supabase Auth with Discord as the identity provider and PKCE for dashboard sign-in.
- Supabase PostgreSQL for persistent data and PostgreSQL Row Level Security for user-scoped settings.
- Discord OAuth provider scopes include identify and guilds so the dashboard can discover the signed-in user's manageable servers.
- Guild settings are keyed by Discord guild ID. The backend verifies membership and management permission on each operation; settings reads and writes use the signed-in user's Supabase access token so RLS applies.
- The direct PostgreSQL connection is restricted to trusted server-side operations such as membership synchronization and bot allowlisting. Database credentials are never sent to browsers.
- Code execution remains a separate isolated runner. Never execute user-submitted code inside the Discord bot or dashboard process.

## Implementation progress

The branch currently contains environment configuration, Supabase schema and initial RLS policies, PostgreSQL membership and allowlist operations, Supabase Discord PKCE login, encrypted sessions, CSRF protection, a multi-server selector, a basic RLS-backed JSON settings editor, central bot startup, invite applications with owner-only Accept/Deny controls, and initial programming/community/moderation commands.

This is not feature parity. Full AutoMod, anti-nuke, raid protection, Modmail, reminders, AFK persistence, staff configuration, tags, subscriptions, giveaways, starboard, advanced programming tools, isolated runner integration, and complete owner dashboard pages remain outstanding. See docs/IMPLEMENTATION_STATUS.md.

## Owner setup and release

Follow docs/OWNER_SETUP.md after the Go implementation is ready for integration. Do not commit real .env values. Do not deploy until the workflow passes, Supabase migration and OAuth have been tested, and cross-guild isolation has been verified with separate accounts and guilds.