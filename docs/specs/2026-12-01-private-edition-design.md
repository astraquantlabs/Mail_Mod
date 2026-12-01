# Private Programming Bot — Product and Architecture Specification

- Status: Approved architecture; detailed implementation review pending
- Target repository: `astraquantlabs/Program_bot-` (private)
- Reference implementation: `astraquantlabs/Modmail-Python.bot` (public, unchanged)
- Runtime: Go
- Persistence: SQLite
- Dashboard: Go HTML templates + HTMX
- Deployment: explicitly out of scope until separately authorized

## 1. Product boundary

This repository contains the owner's centrally operated, invitation-only edition of Programming Bot and its dashboard. It is separate from the public, self-hosted Python edition. The public repository must not be modified as part of this project.

The private edition is one centrally operated Discord application. Approved Discord servers are managed by one dashboard, but each guild has independent configuration and authorization boundaries. The bot must not expose setup/configuration commands; supported configuration is managed through the dashboard.

The private edition must preserve the existing public bot's supported user-facing capabilities, command behavior, permissions, and embed presentation unless a change is explicitly required by this specification. A command-by-command parity inventory and regression mapping are required before feature ports are considered complete.

## 2. Approved architecture

- **Go**: Discord gateway client, command handling, application services, dashboard HTTP server, OAuth2 callback handling and API.
- **SQLite**: persistent applications, approvals, guild allowlist, per-guild settings, audit events, dashboard sessions and migration metadata.
- **Go templates + HTMX**: server-rendered dashboard; no separate Node/Bun runtime.
- **Static assets**: locally served CSS, small JavaScript enhancements and icons. No browser-side secrets.
- **Discord API**: gateway events, interactions, guild checks, OAuth2 bot authorization and current user/guild identity.
- **Optional external isolated runner**: submitted code must never execute inside the bot or dashboard process. Preserve the existing runner boundary; its deployment and supported language images require a separate security review.

Keep the application modular: configuration, Discord adapter, command registry, authorization, application workflow, guild policy, persistence, dashboard handlers, templates, audit and health packages. Avoid a monolithic main package.

## 3. Invitation and approval workflow

### 3.1 Request command

The exact command syntax is:

```text
!invite_request [server link] [server members] [server id]
```

It is accepted only inside the configured official owner server. The official owner-server ID and owner Discord user ID are private deployment configuration; they are not values supplied by an applicant and must never be committed to Git.

A valid request records the invoking Discord user ID and username, the supplied member count, invite URL, target guild ID, creation time and request state. The request is posted to private application channel `1574044677399912468` as an embed with applicant, supplied member count, invite URL and target server ID, plus **Accept ✅** and **Deny ❌** buttons.

The supplied member count and invite URL are applicant-provided claims. They must be displayed as submitted and clearly treated as unverified until independently checked. Do not fetch arbitrary URLs or follow redirects from an untrusted invite string. Parse and validate Discord invite codes using an allowlisted Discord URL format.

### 3.2 Decision authorization

Only the configured global owner identity may accept or deny. Channel visibility, Discord roles, message ownership and button custom IDs are not sufficient authorization.

Approval actions must be bound to a persistent request ID, be one-time, expire, and be safe against duplicate or replayed interactions. Denial records the actor and timestamp. All decisions are audit logged.

### 3.3 OAuth2 authorization

After acceptance, create a Discord bot authorization URL that requests the required bot scopes and minimum permissions. The requested guild ID must be included as a server-specific authorization constraint using Discord's supported guild selection behavior where possible. The resulting OAuth2 callback/installation must be validated against the approved request and target guild ID.

Do not assume Discord's OAuth2 URL alone cryptographically guarantees the selected guild. On every gateway guild-join event, check the persistent approved-guild registry. If the guild ID is not approved, immediately leave it and create a security audit event. The approved guild is the only guild the bot remains in for that approval.

An OAuth2 installation may be attempted by another person; the actor does not override the target guild restriction. If the bot is invited to any other guild, it leaves that guild. The bot cannot prevent the initial join event from occurring, so documentation must say "leave immediately" rather than claiming the invite is technically impossible.

### 3.4 Guild lifecycle

- One approval record authorizes one target guild ID.
- Guild configuration is isolated by guild ID.
- Revocation removes the guild from the active allowlist and triggers a leave operation.
- Re-approval requires a new owner decision.
- Duplicate pending requests for the same guild must be handled idempotently.
- The bot must fail closed if the authorization store is unavailable: it must not treat an unknown guild as approved.

## 4. Dashboard requirements

The dashboard is the only supported configuration surface. It must have more than five navigable pages, responsive mobile and desktop layouts, Discord OAuth2 sign-in, clear loading/error/empty states, accessible controls, audit history and server selection.

Initial page map:

### Owner-only global pages
1. Overview
2. Applications
3. Approved servers
4. Bot health and runtime status
5. Global settings
6. Audit log

### Per-server pages
1. Server overview
2. Member commands and help
3. Programming tools
4. Community features
5. Roles and welcome
6. Moderation
7. AutoMod
8. Anti-nuke and raid protection
9. Modmail and tickets
10. Logs and history
11. Staff roles and permissions
12. Server configuration

Page access is role-aware, but authorization must always be enforced by the backend. Global owner privileges cannot be granted through server roles. Each per-server request must be scoped to the selected guild and revalidated against current authorization.

The dashboard must replace setup commands. Existing setup/configuration-only commands are removed from the private command registry; their supported settings are exposed in the corresponding dashboard pages. Do not remove unrelated member or staff functionality.

## 5. Commands and feature parity

The public reference repository currently documents these feature families:

- Programming: syntax validation, optional formatting, error explanations, snippets, package/documentation lookup, project analysis, AST-based review, README drafting, dependency inspection, bounded regex, JSON/YAML formatting, quizzes, read-only GitHub lookup, PEP/language references and character information.
- Code runner: optional isolated execution for Python, JavaScript, C, C++ and Java through a separate runner boundary.
- Community: polls, suggestions, self-assignable roles, AFK, reminders, tags, welcome messages and giveaways.
- Moderation: moderation actions, role hierarchy checks, case history, staff permission controls.
- AutoMod: spam, mention, link, phishing, exposed-credential and attachment policies.
- Security: audit-log-correlated anti-nuke detection, raid protection and security event history.
- Modmail: private member-to-staff support threads.
- Utility/information: help, bot/server/member information and operational utilities.

Before porting command behavior, produce a full inventory from every command decorator and map each public command to its private Go command, dashboard destination and regression tests. Do not infer exact command counts from README feature bullets.

Member and staff command sections must have equal command counts, as requested. Preserve every command and behavior; if the inventories are unequal, use a documented, user-approved classification or balanced presentation grouping rather than silently deleting or inventing commands. Owner-only operational controls remain a separate owner section and are not included in the member/staff equality calculation unless explicitly approved.

All existing embeds should be reproduced with equivalent titles, descriptions, fields, colors, footers, pagination and interaction behavior where applicable. Build shared embed builders so formatting remains consistent.

## 6. Security and privacy

- Keep Discord bot token, OAuth client secret, session signing key and owner IDs in environment/host secrets only.
- Never store secrets in templates, static assets, browser responses, logs or Git.
- Use secure, HttpOnly, SameSite cookies; CSRF protection; OAuth state validation; short-lived sessions and rotation/revocation.
- Enforce owner-only decisions server-side.
- Validate all guild IDs and scope all database reads/writes to the authenticated guild.
- Use prepared SQL statements, bounded request bodies, rate limits and structured audit logging.
- Use least-privilege Discord permissions and explain missing permissions in the dashboard.
- Do not execute submitted code in the bot/API process.
- Redact tokens, invite secrets and session credentials from logs.
- Treat applicant-supplied member count and invite as untrusted input.

## 7. Persistence

SQLite is the initial approved storage engine. Use schema migrations, foreign keys, transactions, WAL mode where appropriate, busy timeout, indexes and backups. Store request status transitions and audit records durably. Do not keep authorization state only in process memory.

The application should use repository interfaces so a later PostgreSQL implementation can be added without rewriting command or dashboard business logic. SQLite is the initial single-instance target; multi-instance operation is not claimed.

## 8. Testing and acceptance criteria

- Unit tests for command parsing, official-server guard, request state transitions, owner-only decisions, approval expiry, OAuth state, allowlist decisions and guild configuration isolation.
- SQLite integration tests for migrations, transactions, uniqueness and persistence across restart.
- Discord adapter tests using fakes for interaction acknowledgements, embed construction, button authorization and unauthorized-guild leave behavior.
- HTTP tests for OAuth callback, session/CSRF behavior, role checks, guild scoping and dashboard mutations.
- Regression mapping for every inventoried public command and embed.
- Security tests for replayed buttons, forged request IDs, cross-guild access, invalid invite URLs, unapproved guild joins and database failures.
- Build and test commands must run in CI with Go's race detector where applicable.
- No claim of full parity until the command inventory is mapped and the relevant regression tests pass.

## 9. Delivery phases

1. Inventory and specification: command catalog, embeds, permission behavior, data models and dashboard page map.
2. Foundation: Go module, configuration, SQLite migrations, logging, Discord client lifecycle and health checks.
3. Invitation control plane: request command, owner-only decision buttons, OAuth2 approval and guild allowlist enforcement.
4. Dashboard foundation: Discord OAuth login, session security, owner pages, guild selection and per-guild authorization.
5. Feature ports: commands and services in tested groups, preserving embeds and permissions.
6. Dashboard feature coverage: expose configuration and management for every supported feature; remove setup-only commands.
7. Parity and hardening: regression suite, security review, operational docs and measured resource benchmarks.

No deployment, hosting changes, production token setup or public-repository changes are authorized by this specification.

## 10. Decisions still required before final implementation

- Official owner Discord server ID.
- Global owner Discord user ID.
- Whether member/staff command equality excludes owner-only commands (recommended: yes).
- Exact dashboard permission templates and which staff roles can edit each page.
- Whether the isolated code runner will be retained as a separately hosted service or deferred from the first private release.

These values must be supplied/configured privately; do not put them in the repository.
