# PostgreSQL Schema Reconciliation — Node Port

**Reviewed:** 2026-12-03  
**Source:** Existing migration chain and Go storage adapter on `go-port`  
**Implementation branch:** `node-port`  
**Database changes:** None. No live database was connected and no migration was applied.

## Decision

Do not rewrite or reorder the existing migration files. Treat `public.bot_guilds` as the authoritative installation/approval registry for new control-plane code because the Go gateway, approval, revocation, and final `has_guild_role()` function use it. Keep `public.guilds` as a compatibility registry until an additive migration has been tested against a sanitized snapshot of the actual Supabase project.

The Node storage layer must not assume that the historical migrations created a single unified schema. Any repository that writes feature tables referencing `public.guilds` must preserve the matching registry row until that dependency is migrated. Do not delete or rename either registry in this port.

## Observed table ownership and foreign keys

| Object | Registry / dependency | Current interpretation |
|---|---|---|
| `bot_guilds` | Primary installation registry | Authoritative approved/installed state. |
| `guilds` | Separate legacy feature registry | Still referenced by AutoMod and Modmail tables. |
| `guild_memberships` | FK to `bot_guilds` under the first migration | The first migration wins; the later `CREATE TABLE IF NOT EXISTS` does not replace its columns or FK. |
| `guild_settings` | FK to `bot_guilds` under the first migration | Same first-definition behavior. |
| `automod_configs`, `automod_events` | FK to `guilds` | Feature tables remain tied to the compatibility registry. |
| `modmail_tickets`, `modmail_messages` | FK to `guilds` | Feature tables remain tied to the compatibility registry. |
| `moderation_cases` | FK to `bot_guilds` | Control-plane registry is authoritative for moderation cases. |
| `audit_events` | FK to `bot_guilds` under the first migration | Later duplicate definition is skipped. |
| `applications` | Global application table | Used by the Go application workflow. |
| `guild_applications`, `approved_guilds` | Separate global workflow tables | Created by the other initial migration; not used by the inspected Go storage methods. |

## Migration-chain hazards

1. `001_initial_schema.sql` creates `bot_guilds`, `guild_memberships`, `guild_settings`, `applications`, and `audit_events`.
2. `202612010001_initial_schema.sql` later creates `guilds`, but its `CREATE TABLE IF NOT EXISTS` statements for `guild_memberships`, `guild_settings`, and `audit_events` are no-ops on a fresh lexically ordered install. Those later table definitions and foreign keys are not applied.
3. The same second migration creates AutoMod and Modmail tables with foreign keys to `guilds`, resulting in two registries with different feature-table dependencies.
4. `202612020002_go_storage_schema.sql` adds missing membership metadata but does not reconcile all earlier table definitions. Its `CREATE TABLE IF NOT EXISTS` for `global_owners` does not add columns if the first definition already exists.
5. `202612020003_global_owner_rls_and_automod_audit.sql` changes the role helper and adds an AutoMod audit trigger.
6. `202612020006_active_guild_membership_rls.sql` makes the final role helper depend on approved and installed `bot_guilds` rows. It does not remove the legacy `guilds` registry.
7. The Go approval flow writes both registries, but install/uninstall state changes update `bot_guilds`; the legacy `guilds.bot_installed` value can therefore become stale. New code must not use that legacy flag as an authorization source.

## Node transaction boundary

The Node adapter now exposes two intentionally separate paths:

- `withServiceTransaction`: private bot/backend operations using the private database connection. Never call this from a browser-facing route. Every query must still include explicit tenant keys and parameterized values.
- `withGuildTransaction`: dashboard operations run inside one transaction after switching to the `authenticated` database role and setting Supabase-compatible request claims with transaction-local `set_config(..., true)`. The user UUID must come only from a server-validated OAuth session, never from client input.

The role switch and claims are transaction-local so commit/rollback resets them before a pooled connection is reused. The adapter also sets `app.current_guild_id` transaction-locally for repository-level scope checks. Existing migrations do not yet enforce that custom setting in RLS policies; every dashboard repository must still include an explicit `guild_id = $n` predicate and rely on existing RLS as an additional boundary.

**Important verification gate:** The role switch, claim propagation, grants, and RLS behavior have not yet been exercised against a disposable Supabase database. Do not describe dashboard database access as RLS-verified until integration tests with two users and two guilds pass using the same connection strategy and role as production.

## Required non-production investigation before any migration

1. Capture a schema-only snapshot of the actual Supabase project (never commit credentials or customer data).
2. Inspect `information_schema.columns`, `pg_constraint`, `pg_indexes`, `pg_policies`, triggers, functions, grants, and table ownership.
3. Compare the live schema to every migration and this inventory; identify any manually applied or partially applied migration.
4. Confirm which tables contain records in `guilds` and `bot_guilds`, and whether every active bot guild has a matching feature-registry row.
5. Verify `SET LOCAL ROLE authenticated`, `request.jwt.claim.sub`, and `request.jwt.claims` on the exact Supabase connection role/pooler mode intended for deployment.
6. Run two-user/two-guild tests proving cross-guild reads and writes are denied, including Modmail and AutoMod.
7. Test any additive registry synchronization migration on both an empty disposable database and a sanitized copy of the live schema/data.
8. Verify backup and rollback/recovery before requesting production migration approval.

## Deferred migration proposal

A future additive migration may synchronize the compatibility `guilds` registry from `bot_guilds`, backfill missing rows, and keep the legacy `bot_installed` flag aligned while old feature tables still reference `guilds`. The exact SQL must be authored only after live-schema inspection and data comparison. It must not drop tables, rewrite identifiers, delete rows, or change existing user data.

No migration is included in this Node infrastructure commit.
