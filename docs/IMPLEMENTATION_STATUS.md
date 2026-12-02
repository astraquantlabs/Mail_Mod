# Implementation status (go-port)

This is a work-in-progress implementation record. Files committed to GitHub have not yet been built or run in this environment.

## Written to the branch

- Go module and environment configuration loader.
- .env.example, .gitignore, and configuration documentation.
- Supabase PostgreSQL schema for guilds, memberships, settings, applications, and audit events.
- Initial RLS policies and guild settings update trigger.
- PostgreSQL storage methods for guild allowlisting, membership synchronization, application decisions, and install-state tracking.
- Discord gateway startup, allowlist enforcement, command registry, and core commands.
- Supabase Discord PKCE login, encrypted HttpOnly session cookie, token refresh, logout, and signed CSRF cookie.
- Discord guild discovery using the provider token and identify/guilds scopes.
- Multi-server selector and a JSON settings editor using the signed-in user's JWT against Supabase REST so RLS applies.
- Invite request command, verified invite metadata, owner-only Accept/Deny buttons, and guild-locked installation link.
- Initial programming and community commands.
- Persistent moderation case service with strict guild/user ID, kind, reason, and status validation.
- PostgreSQL moderation-case storage with tenant-scoped queries and transactionally paired audit events.
- Staff-only warning, private-note, case-history, kick, ban, timeout, unban, and purge commands. Kick/ban/timeout/unban outcomes update the durable case status.
- Unit tests for moderation validation, command registration, and status transitions.
- Command registry now validates command names and all aliases before mutating state; regression tests cover alias/name collisions, duplicate aliases, and atomic failure behavior.
- Added `202612020006_active_guild_membership_rls.sql` so stale memberships cannot retain ordinary-user access to revoked or uninstalled guilds through direct Supabase REST/RLS paths. This migration is committed but has not been applied or integration-tested against Supabase.
- Prefix commands are implemented in the current message-command registry. Full slash-command registration and shared prefix/slash authorization are not yet implemented or verified.
- Previous CI baseline: GitHub Actions run [46923010067](https://github.com/astraquantlabs/Program_bot-/actions/runs/46923010067) passed formatting, migration-version and SQL-delimiter checks, module metadata, `go test ./...`, `go vet ./...`, and `go build ./cmd/programmingbot` on commit `ea2c43281bea83d917127e23093450d187922c5a`. This run predates the alias-registry and RLS migration corrections in the current branch; those changes still require a fresh CI run.

## Not yet implemented or not yet verified

- Full command/feature parity with the uploaded Python source (all 29 cogs and their behavior).
- Case editing/reversal and appeals, comprehensive moderation logging, and staff role configuration.
- Full AutoMod enforcement, anti-nuke, anti-raid, Modmail, giveaways, reminders, AFK persistence, tags, subscriptions, starboard, and advanced programming tools.
- Isolated code-runner service port and integration.
- Full owner dashboard data pages and revoke-server action.
- Complete dashboard settings forms for each feature (the current editor is a generic JSON editor).
- End-to-end OAuth testing against the actual Supabase project.
- SQL migration execution and RLS tests with two separate Discord accounts and two guilds.
- End-to-end Discord integration tests and PostgreSQL migration/RLS integration tests.

## Release gate

Do not deploy or call this production-ready until CI succeeds, the migration is applied, OAuth works, cross-guild access tests pass, and the full feature port is complete.