# Programming Bot — Node.js migration branch

This branch is the Node.js + TypeScript migration of the private, centrally operated Programming Bot. The existing Go implementation is preserved on `go-port` as a rollback/reference branch.

## Current migration status

This is an active migration, **not a production-ready replacement yet**.

Implemented on `node-port`:
- Node.js 24 + strict TypeScript project configuration.
- Environment validation for Discord, Supabase PostgreSQL, Redis, sessions, origins and runner credentials.
- Structured logging with credential redaction.
- Bounded PostgreSQL pool with TLS enforcement and transaction-scoped Supabase user/guild context.
- Redis client with bounded connection/retry settings and cleanup.
- Dependency readiness checks.
- Managed startup/shutdown lifecycle with reverse-order cleanup.
- Discord gateway startup and Fastify HTTP health endpoints.
- Automated tests for configuration, logging, PostgreSQL transactions, Redis lifecycle, readiness and startup/shutdown.
- Source inventory and feature parity tracking against the Python source.

Not yet ported or not verified:
- Full prefix and slash command registry and shared command authorization.
- Complete moderation, AutoMod, anti-nuke, anti-raid and Modmail modules.
- Community features, programming lookup tools and isolated code-runner integration.
- Supabase Discord OAuth, session management, CSRF and full multi-page owner dashboard.
- Guild application approval, allowlisting, revocation and complete tenant-scoped repositories.
- Schema reconciliation, real Supabase migrations and two-user/two-guild RLS integration tests.
- End-to-end Discord tests, production load tests and deployment verification.

The runtime currently provides the gateway and health-check foundation; it does not yet expose the full bot feature set. Do not invite the bot to production servers on the basis of this branch's current state.

## Architecture and safety boundaries

- One centrally operated Discord bot; guild access remains approval-only.
- Keep the Go implementation and production database untouched during migration.
- Use Supabase PostgreSQL and the existing Redis service; no destructive schema changes.
- Browser requests must use a verified OAuth session and user-scoped RLS transactions. Never trust a user ID supplied by the browser.
- Bot/service-role database operations must remain server-side and tenant-scoped.
- Server setup, AutoMod/security configuration, moderation settings and staff permissions are dashboard-only.
- Prefix and slash commands must share one handler and one authorization policy.
- Never execute user-submitted code in the bot/API process. Use a separately isolated runner over authenticated TLS.
- Never commit secrets. Configure environment variables through the hosting provider.

## Development

Requirements: Node.js 24 and npm 11.

```sh
npm ci
cp .env.example .env
# Fill required values locally; never commit .env.
npm run dev
```

Production build:

```sh
npm ci
npm test
npm run typecheck
npm run lint
npm run format:check
npm run build
npm start
```

The process binds to `0.0.0.0` and uses `PORT`. Health endpoints:
- `GET /health/live`
- `GET /health/ready`

Readiness requires PostgreSQL, Redis and the Discord gateway. In development, Redis may be omitted, but readiness will remain false.

## Deployment policy

No deployment is authorized by this repository change. Do not apply database migrations or connect production credentials until schema reconciliation and RLS integration tests are complete. Do not merge this branch into `main` until the release gates above pass.
