# Go to Node.js + TypeScript Migration Design

**Date:** 2026-12-02  
**Repository:** `astraquantlabs/Program_bot-`  
**Source branch:** `go-port`  
**Target branch:** `node-port`  
**Status:** Design approved by project owner; specification pending review

## 1. Goals and non-goals

Migrate the private, centrally operated Programming Bot from Go to Node.js + TypeScript while preserving existing product behavior, data, tenant boundaries, and approval-only installation. Rebuild missing features rather than silently dropping them. Keep the existing Go implementation available for reference and rollback.

This migration does not authorize production deployment, public exposure, destructive database changes, or changes to production secrets. The public Python project remains separate and is a feature-reference source, not a deployment target.

## 2. Technology decisions

- Node.js LTS and TypeScript with strict compiler settings.
- discord.js for Discord Gateway, interactions, and command registration.
- Fastify for HTTP APIs and dashboard-serving endpoints.
- PostgreSQL through the `pg` driver, retaining Supabase as the managed database and preserving Supabase RLS semantics.
- Upstash Redis through the official `redis` client, using TLS in production.
- Zod for runtime validation at untrusted input boundaries.
- Node.js built-in test runner for lightweight unit tests; integration tests use the same runner with isolated local services.
- ESLint and Prettier for static quality and formatting.
- Lightweight server-rendered dashboard pages initially; avoid adding a heavyweight frontend runtime to the constrained bot host unless an audited requirement justifies it.

Pin compatible dependency versions and commit the lockfile. Select the currently supported Node.js LTS version when implementation begins.

## 3. Runtime and module boundaries

Run one Node.js process initially to fit the current Heaven Cloud(e) resource envelope. Keep the bot gateway, HTTP server, feature modules, storage adapters, and shared services logically isolated so they can be separated later if measured load requires it.

Responsibilities:
- Bot: gateway lifecycle, event dispatch, command registration, prefix and slash command adapters.
- API: health/readiness endpoints, OAuth callbacks, authenticated dashboard routes, request validation.
- Dashboard: presentation only; no direct database credentials or privileged operations in the browser.
- Modules: moderation, AutoMod, anti-nuke, anti-raid, Modmail, programming, community utilities, games, and other audited source features.
- Store: PostgreSQL repositories and Redis-backed ephemeral state.
- Security: authorization, session/CSRF controls, rate limits, tenant checks, audit events.
- Services: shared application workflows independent of Discord transport.

Use graceful shutdown, bounded request timeouts, structured logs, and explicit readiness checks. Bind HTTP to `0.0.0.0` and the host-provided `PORT`.

## 4. Repository and branch policy

- Preserve `go-port` unchanged as the Go reference and rollback branch.
- Build the Node implementation on `node-port`, created from `go-port`.
- Keep repository name `Program_bot-`.
- Audit the repository and the separate public Python source before deciding exact file layout or feature parity.
- Do not delete Go history or force-push.
- Do not deploy or expose the bot publicly without separate approval.

## 5. Dashboard authentication and authorization

Retain the existing Supabase Discord OAuth PKCE design where compatible:
- Request only the required Discord scopes (`identify` and `guilds` for the existing dashboard flow).
- Validate OAuth state and callback parameters.
- Use secure, HttpOnly session cookies with appropriate SameSite and Secure settings.
- Enforce CSRF protection on state-changing browser requests.
- Validate allowed origins and redirect destinations.
- Refresh and revoke sessions safely.
- Never expose Supabase service-role credentials, database URLs, bot tokens, or session secrets to browser code.

Every protected dashboard operation must authorize the authenticated user and the target guild. Re-check relevant Discord guild permissions for guild administrators. Owner-only operations must use a server-side owner identity configured through environment variables, not client-supplied claims.

## 6. Tenant isolation and installation workflow

- Every guild-scoped read and write must include and validate the guild ID.
- Enforce database RLS and application-level authorization together; neither replaces the other.
- Test cross-guild and cross-user access using at least two users and two guilds.
- Preserve approval-only installation.
- Validate applicant-provided guild IDs, invite links, and member-count claims as untrusted input.
- Verify invite metadata where possible, use expiring single-use approvals, and audit decisions.
- Unauthorized guild joins must be rejected and the bot must leave promptly.
- Preserve owner approval/denial workflow and existing application channel configuration through environment variables.

## 7. Data and Redis migration

- Reuse compatible Supabase PostgreSQL tables, indexes, constraints, triggers, and migrations.
- Review every existing migration in order before writing new migrations.
- Add forward migrations for schema changes; never reset or drop existing production data as a migration shortcut.
- Keep persistent business records in PostgreSQL.
- Use Redis only for appropriate ephemeral state, caching, rate limiting, locks, and coordination.
- Use TLS for production Redis connections.
- Test migration application and rollback/recovery procedures against a non-production database before production consideration.
- Do not apply migrations to the existing production database without separate explicit approval.

## 8. Feature scope

Perform a source audit before asserting parity. The intended scope includes:

1. Moderation: warnings, notes, cases, kick, ban, timeout, unban, purge, case history, appeals, and supported case editing/reversal workflows.
2. Auto-moderation: configurable filters for spam/flooding, mention abuse, links/invites, prohibited terms, and common obfuscation/evasion patterns. Include a false-positive guard, explainable actions, auditability, and tests.
3. Anti-nuke: detect risky administrative action patterns, apply configurable safeguards, and log decisions. Avoid irreversible automatic actions without explicit policy and recovery safeguards.
4. Anti-raid: detect suspicious join bursts and coordinated activity with configurable thresholds and safe defaults.
5. Modmail: private support channels, staff replies, user notifications, and transcript handling with access controls.
6. Programming tools: GitHub, PyPI, Stack Overflow, and other verified source features.
7. Community utilities: AFK, reminders, tags, starboard, giveaways, subscriptions, and other audited source features.
8. Games and interactive community commands.
9. Staff tools and role-based permissions.
10. Owner controls, installation approval, server revocation, and audit visibility.

Prefix (`!`) and slash (`/`) commands must call shared application logic and share permission checks. Dashboard-only setup and security configuration must not be exposed as staff chat commands unless explicitly specified in the audited product requirements.

## 9. Code execution isolation

Any feature that executes submitted code must run in a separately isolated runner service or equivalent sandbox. Do not execute user-submitted code inside the Discord bot or dashboard process. Runner design requires a separate threat model, resource/time limits, filesystem/network restrictions, and independent approval before deployment.

## 10. Testing and quality gates

Each module must include relevant unit tests and regression tests before being considered complete. Use integration tests for PostgreSQL, Redis, OAuth, and Discord-facing behavior where practical.

Required verification includes:
- TypeScript strict compilation, lint, formatting, and production build.
- Command registration, prefix/slash parity, permission and interaction tests.
- OAuth state, session, CSRF, origin, and authorization tests.
- Two-user/two-guild tenant-isolation and RLS tests.
- Migration integrity and recovery tests on non-production data.
- AutoMod false-positive and evasion tests, including examples such as spaced characters, punctuation substitutions, and Unicode confusables.
- Anti-nuke/anti-raid threshold, false-positive, permission, and recovery tests.
- Modmail privacy and transcript access tests.
- Load and memory profiling within the actual host limits.
- Fresh CI on the final candidate commit.

Do not claim production readiness until the required release gates have passed with recorded evidence.

## 11. Hosting and operations

Target the existing Heaven Cloud(e) host and existing Supabase/Upstash services. Treat the current host memory and disk limits as constraints, verify their current values before tuning, and avoid adding heavyweight always-on processes. Provide health and readiness endpoints, structured logs, graceful shutdown, and documented environment variables. Keep secrets in host environment configuration and out of Git.

## 12. Phased delivery

0. Audit repository, Go implementation, Python feature reference, and existing database migrations.
1. Node project foundation, configuration, logging, and CI.
2. PostgreSQL/Redis adapters and migration compatibility.
3. Discord gateway, command registry, and prefix/slash adapters.
4. OAuth, API, dashboard foundation, and tenant authorization.
5. Moderation and staff permissions.
6. Auto-moderation.
7. Anti-nuke and anti-raid.
8. Modmail.
9. Programming commands.
10. Community utilities and games.
11. Owner dashboard completion and audited remaining features.
12. Integration, security, performance, and release verification.

Complete one module at a time. Stop at phase boundaries for owner review. The owner may request changes before the next phase.

## 13. Explicit approval boundaries

The approved migration design permits work on the `node-port` development branch and non-production implementation artifacts. It does not authorize:
- Production deployment or public bot installation.
- Applying migrations to the production Supabase database.
- Deleting or rewriting existing production data.
- Force-pushing or deleting `go-port`.
- Publishing secrets or changing production credentials.
- Enabling code execution without a separately reviewed sandbox.
