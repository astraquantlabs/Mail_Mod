# Node.js migration status

Last reviewed: 2026-12-03  
Branch: `node-port`  
Rollback/reference: `go-port` (unchanged)

## Implemented

- Node.js 24 / TypeScript strict project foundation and dependency manifest.
- Validated configuration and structured secret-redacting logger.
- PostgreSQL TLS pool, readiness ping, transaction-local authenticated user and guild claims, and trusted service transaction boundary.
- Redis client, bounded reconnect policy, startup PING and cleanup.
- Dependency readiness checks.
- Runtime lifecycle coordinator with ordered startup, reverse-order rollback and idempotent shutdown.
- Discord.js gateway connection and Fastify liveness/readiness endpoints.
- npm start/development scripts.
- Automated tests for config, logging, PostgreSQL transaction isolation mechanics, Redis lifecycle, readiness, and lifecycle rollback/shutdown.
- Static Python source inventory and feature parity matrix.

## Not implemented / not release verified

- Full command registry, prefix/slash adapters, common authorization and permission policy.
- Moderation, cases, AutoMod, anti-nuke, anti-raid, Modmail and their persistent repositories.
- Community features (AFK, reminders, giveaways, tags, starboard, welcome, self-roles, subscriptions).
- Programming provider commands and isolated code-runner integration.
- Supabase Discord OAuth, secure dashboard sessions/CSRF and the multi-page owner dashboard.
- Approval-only guild installation, allowlisting and revocation lifecycle.
- PostgreSQL schema reconciliation and safe forward-only migration.
- Supabase integration tests proving RLS isolation across separate users and guilds.
- Discord end-to-end tests, performance/load tests, security review and deployment verification.

## Known release blockers

1. The legacy SQL migrations define overlapping guild registries and must be reconciled before adding Node repositories or applying new SQL.
2. The Node runtime currently connects the Discord gateway but does not implement the bot's feature modules. Do not treat it as a usable replacement bot.
3. The runtime readiness endpoint requires PostgreSQL, Redis and a ready Discord gateway. It does not prove schema compatibility or feature correctness.
4. GitHub Actions must pass tests, type-check, lint, formatting and build on the latest commit.
5. Production credentials, migrations and deployment remain untouched and require separate authorization.

## Safe next sequence

1. Complete and verify the Node foundation CI.
2. Resolve schema registry ownership and document the canonical tenant key without modifying production data.
3. Add migration-safe PostgreSQL repositories and RLS integration tests.
4. Port shared authorization and command dispatch before individual commands.
5. Port feature modules with behavioral tests, starting with moderation/AutoMod and security controls.
6. Port OAuth/dashboard and guild approval/revocation workflows.
7. Run staging integration, load and security tests before considering production cutover.

The migration is not complete and is not production-ready.
