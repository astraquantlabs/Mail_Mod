# Program Bot

Private Discord bot and dashboard platform. This repository is being migrated in place; the Go implementation remains preserved on `go-port`. The Node implementation is developed on `node-port`. The default `main` branch is not changed by this work.

## Status

The Node branch is **under active development and is not production-ready**.

Current JavaScript foundation:
- Node.js 20.19+ with ES modules.
- Validated environment configuration with dotenv and Zod.
- Pino structured logging with credential and token redaction.
- Bounded PostgreSQL pool with TLS verification and tenant-scoped transaction helpers.
- ioredis client with bounded connection retries and graceful cleanup.
- Immutable SQL migration runner with SHA-256 drift detection, PostgreSQL advisory locking, per-migration transactions and explicit operator invocation.
- Automated Node.js tests for configuration, logging, PostgreSQL, Redis, transactions and migration behavior.

Legacy TypeScript files remain temporarily as migration references and are not the target implementation. The runtime entrypoint and Discord sharding lifecycle will be converted to JavaScript in a later module.

Not yet implemented or verified:
- Discord.js v14 ShardingManager runtime and unified prefix/slash command router.
- Server-side command authorization for approved/installed guilds, guild owners, Manage Server, and dashboard-configured staff roles. Dashboard-only commands are rejected by the Discord registry.
- Full AutoMod, false-positive guard, reputation feeds and enforcement.
- Anti-nuke, anti-raid, moderation cases and appeals.
- Modmail and dashboard inbox.
- Programming lookup commands and games, including the snowball game.
- Express, Socket.io and React dashboard with Discord OAuth2.
- Dashboard configuration, live pub/sub updates, analytics and audit views.
- Full schema reconciliation and two-user/two-guild PostgreSQL RLS integration tests.
- Production load, security and deployment verification.

Do not invite this branch to production servers yet.

## Architecture and security boundaries

- Bot shards, dashboard API and background workers are separate runtime services.
- PostgreSQL is the source of truth for persistent data; Redis is used for cache, rate limits, queues and pub/sub.
- Dashboard requests must use verified OAuth sessions and server-side authorization. Never trust a guild ID, user ID or role list supplied by the browser.
- Browser-facing guild data must be protected by PostgreSQL RLS and tenant-scoped transactions.
- Bot/service database credentials remain server-side.
- Server setup, AutoMod/security configuration, moderation settings and staff permissions are dashboard-only.
- Prefix and slash commands must share one handler and authorization policy.
- User-submitted code must never execute inside the bot or API process.
- Never commit secrets. Use environment variables or the hosting provider's secret manager.

## Requirements

- Node.js 20.19 or newer
- npm 10 or newer
- PostgreSQL with TLS enabled
- Redis (TLS is required in production)

## Local setup

```sh
npm ci
cp .env.example .env
# Edit .env with local development credentials.
npm test
npm run lint
npm run format:check
```

The foundation is not yet a runnable production bot. The Discord runtime and dashboard are being added module by module.

## Database migrations

Migrations are intentionally **not** run during application startup.

```sh
npm run db:migrate
```

Only reviewed files in `database/migrations/` are executed. Use six-digit immutable filenames such as `000001_create_core_tables.sql`. The runner uses a PostgreSQL advisory lock and verifies checksums. Do not copy the existing `supabase/migrations/` files into this directory until the conflicting guild registries and RLS policies have been reconciled.

Run migrations against a disposable development database first. Production migration execution requires a separate explicit operator decision.

## Verification

```sh
npm test
npm run test:legacy
npm run typecheck
npm run lint
npm run format:check
npm run build
```

CI is required for each module. A passing foundation test suite does not mean the full bot is complete or production-ready.
