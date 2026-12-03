# Supabase PostgreSQL Schema Inventory

**Branch inspected:** `go-port`  
**Status:** Static review only; no SQL was applied to any database.

## Migration order observed

| File | Main objects/changes | Review notes |
|---|---|---|
| `001_initial_schema.sql` | `bot_guilds`, `global_owners`, `guild_memberships`, `guild_settings`, `applications`, `audit_events`; settings trigger; owner/guild helper functions; initial RLS | Initial Go-oriented schema. |
| `202612010001_initial_schema.sql` | `user_profiles`, `guilds`, `guild_memberships`, `guild_settings`, `automod_configs/events`, `modmail_tickets/messages`, `audit_events`, `guild_applications`, `approved_guilds`; RLS | Creates a second guild registry (`guilds`) and overlapping tenant tables using `CREATE TABLE IF NOT EXISTS`. |
| `202612020001_membership_role_escalation_guard.sql` | Replaces membership-management policies | Prevents ordinary admins from granting owner role. |
| `202612020002_go_storage_schema.sql` | Adds `bot_guilds`, `global_owners`, `applications` if absent; adds membership metadata columns | Aligns schema with Go storage adapter. |
| `202612020003_global_owner_rls_and_automod_audit.sql` | Replaces `has_guild_role`; adds AutoMod config audit trigger | Global owners bypass tenant role check; audit trigger stores policy/config changes. |
| `202612020004_moderation_cases.sql` | Adds `moderation_cases` with tenant indexes and RLS | Intentionally no authenticated policies; expected trusted backend access. |
| `202612020005_membership_role_alignment.sql` | Normalizes legacy membership role values and adds role check | Converts administrator/staff/member to admin/moderator/viewer. |
| `202612020006_active_guild_membership_rls.sql` | Replaces `has_guild_role` to require approved+installed `bot_guilds` | Prevents stale memberships from granting access to revoked/uninstalled bot guilds. |

## Tables and data domains observed

- Global installation: `bot_guilds`, `applications`, `guild_applications`, `approved_guilds`.
- Global ownership: `global_owners`.
- User and tenant membership: `user_profiles`, `guilds`, `guild_memberships`.
- Tenant configuration: `guild_settings`, `automod_configs`.
- Moderation/security: `moderation_cases`, `automod_events`, `audit_events`.
- Modmail: `modmail_tickets`, `modmail_messages`.

## Critical schema reconciliation finding

The migration chain contains overlapping initial schemas:
- `001_initial_schema.sql` creates `bot_guilds` and a `guild_memberships` table with required `discord_user_id`, `can_manage`, `source`, and `verified_at` columns.
- `202612010001_initial_schema.sql` separately creates `guilds` and declares `guild_memberships` and `guild_settings` against that second registry.
- Both files use `CREATE TABLE IF NOT EXISTS`; therefore whichever definition creates a shared table first determines its actual columns and foreign keys. The later definition does not reconcile the already-created table.
- Later migrations add metadata and policies but do not remove the second guild registry or comprehensively reconcile every foreign key and policy.

**Consequence:** Do not assume that applying the SQL files in lexical order produces the intended unified schema on every Supabase project. Before implementing the Node repository adapter or proposing any new migration, compare the actual live schema with the intended Go storage queries, RLS functions, and all existing migrations. This is a blocking audit item for database integration. Do not apply or rewrite production migrations as part of the Node code port without separate approval.

## RLS and access-control observations

- Policies use Supabase `auth.uid()` and `authenticated` role.
- Global owner checks use `public.global_owners`.
- Guild authorization uses `public.has_guild_role` / `public.can_manage_guild`.
- The final `has_guild_role` version checks both membership role and active approved/installed state in `bot_guilds`.
- `moderation_cases`, global application tables, and selected global records intentionally have no authenticated-user policies and are expected to be accessed by the trusted backend.
- A direct PostgreSQL service connection may bypass RLS depending on role. A Node adapter must not claim RLS protection if it uses a bypass role without explicitly setting and verifying an authenticated request context. Verify the exact Supabase role/JWT claim propagation using a disposable project.

## Migration safety checklist

- [ ] Inspect live `information_schema` and `pg_policies` in a non-production clone.
- [ ] Compare the live columns, constraints, indexes, foreign keys, triggers, functions, grants, and policies against every migration.
- [ ] Determine whether `guilds` and `bot_guilds` are both intentionally populated or whether one is legacy.
- [ ] Verify all repositories target the correct registry and matching foreign keys.
- [ ] Test the migration chain on an empty disposable database.
- [ ] Test upgrade from a sanitized snapshot of the actual existing project.
- [ ] Verify rollback/recovery from backup.
- [ ] Do not apply migrations to production without separate explicit approval.


## Reconciliation decision (2026-12-03)

The detailed decision and verification checklist are maintained in [database-reconciliation.md](./database-reconciliation.md). In short: `bot_guilds` is the authoritative installation registry for new control-plane code; `guilds` remains a compatibility registry because existing AutoMod and Modmail tables reference it. Neither registry nor any migration is removed or rewritten. The Node adapter has separate trusted-service and user-scoped transaction paths. Supabase role/JWT claim propagation remains unverified until a disposable-project, two-user/two-guild integration test passes.
