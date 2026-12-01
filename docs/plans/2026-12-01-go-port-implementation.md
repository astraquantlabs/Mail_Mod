# Programming Bot Go Edition Implementation Plan

> **For agentic workers:** Use the host's available task-by-task implementation workflow. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port the supplied Python Programming Bot into a private, centrally operated Go application with an owner dashboard, invitation approval, guild allowlisting, and feature parity.

**Architecture:** A single Go codebase owns the Discord gateway client, dashboard HTTP server, Discord OAuth/install flow, application API, and background jobs. SQLite is the initial persistent store; server-rendered Go templates with HTMX provide the dashboard without a Node runtime. Submitted code must execute only in a separately isolated runner boundary, never inside the bot or dashboard process.

**Tech Stack:** Go, discordgo, `modernc.org/sqlite`, Go `net/http`, `html/template`, HTMX, SQLite migrations, Go test.

## Global Constraints

- The destination repository is private: `astraquantlabs/Program_bot-`.
- Work on branch `go-port`; do not modify the public Python repository `astraquantlabs/Modmail-Python.bot`.
- The uploaded ZIP is the behavioral source of truth.
- Preserve existing functionality, command names/aliases, argument semantics, permissions, response behavior and embed presentation unless a command is explicitly identified as setup/configuration-only.
- Move server setup/configuration controls into the dashboard. Retain member/staff operational commands and read-only information/history commands.
- The dashboard must have more than five pages and enforce authorization on the server.
- The member and staff command sections must contain equal numbers of listed commands. Owner-only commands are a separate section and are excluded from that equality. Do not silently remove useful commands to force equality; if the audited source inventory requires additional staff utilities, add real, useful functionality and tests.
- Only the configured owner may accept or deny applications.
- `!invite_request [server link] [server members] [server id]` works only in the configured official owner server and posts an application embed in channel `1574044677399912468`.
- An accepted request generates a server-specific Discord bot-install authorization URL constrained to the approved target guild. The bot maintains a persistent approved-guild allowlist and leaves any guild not on that list as soon as the gateway join event is received.
- The official owner-server ID and global owner Discord user ID are private runtime configuration values. Never commit real tokens, OAuth secrets, or private IDs.
- SQLite authorization failures must fail closed. Application decisions must be owner-only, single-use, auditable and safe against replay.
- Each guild's settings and records must be isolated from every other guild.
- No deployment, hosting setup, or production bot invitation is authorized.

---

## Task 1: Source behavior map and Go foundation

**Files:**
- Create: `go.mod`
- Create: `cmd/programmingbot/main.go`
- Create: `internal/config/config.go`
- Create: `internal/config/config_test.go`
- Create: `internal/storage/sqlite.go`
- Create: `internal/storage/migrations/001_initial.sql`
- Create: `internal/storage/sqlite_test.go`
- Create: `internal/discord/client.go`
- Create: `internal/discord/guild_policy.go`
- Create: `internal/discord/guild_policy_test.go`
- Create: `docs/source-inventory.md`
- Create: `docs/plans/2026-12-01-go-port-implementation.md`

**Interfaces:**
- `config.Load() (Config, error)` loads required secrets and non-secret runtime settings from environment.
- `storage.Open(path string) (*Store, error)` opens SQLite with foreign keys, busy timeout and migration versioning.
- `Store.IsGuildApproved(ctx, guildID string) (bool, error)` is the only source of truth for guild authorization.
- `discord.GuildPolicy.HandleGuildJoin(ctx, guildID string)` keeps approved guilds and leaves all other guilds; storage errors fail closed.
- Discord token, owner IDs, OAuth client secret and session key are never stored in source control or SQLite in plaintext.

- [ ] **Step 1: Add focused failing tests.** Test missing/placeholder token rejection, missing owner IDs, malformed IDs, default prefix, SQLite migration/reopen, duplicate guild approval, revoked guild rejection, and fail-closed behavior when the allowlist cannot be read.
- [ ] **Step 2: Verify the relevant failure.** Run `go test ./internal/config ./internal/storage ./internal/discord`. Expected: tests fail because the package contracts and behavior do not yet exist.
- [ ] **Step 3: Implement the minimum behavior.** Create the Go module; load config without printing secrets; add versioned SQLite schema for approved guilds, applications, guild settings and audit events; implement an allowlist repository and a Discord gateway adapter with a testable leave-guild boundary.
- [ ] **Step 4: Verify the focused pass.** Run the same focused test command. Expected: configuration, migrations, allowlist and fail-closed tests pass.
- [ ] **Step 5: Run the affected integration check.** Run `go test ./...` and `go vet ./...`. Expected: all packages compile and tests pass; no Discord production connection is attempted by tests.
- [ ] **Step 6: Commit the passing deliverable.** Commit as `feat: add Go foundation and guild authorization store`.

## Task 2: Owner-only application workflow and Discord install authorization

**Files:**
- Create: `internal/applications/service.go`
- Create: `internal/applications/service_test.go`
- Create: `internal/discord/invites.go`
- Create: `internal/discord/invites_test.go`
- Modify: `internal/discord/client.go`
- Modify: `internal/storage/migrations/` with a new numbered migration
- Create: `internal/discord/components.go`

**Interfaces:**
- `ApplicationService.Submit(ctx, applicantID, inviteURL, claimedMembers, targetGuildID string) (Application, error)`
- `ApplicationService.Decide(ctx, applicationID, ownerID string, decision Decision) (Application, error)`
- `ApplicationService.InstallURL(ctx, applicationID string) (string, error)`
- `InviteVerifier.Resolve(ctx, inviteURL string) (InviteDetails, error)`
- `GuildPolicy.ApproveGuild(ctx, guildID, applicationID string) error`

- [ ] **Step 1: Add focused failing tests.** Cover command invocation outside the official owner guild, wrong application channel, malformed invite URL, invalid or mismatched guild ID, claimed member-count mismatch, duplicate requests, expired/decided application, non-owner accept/deny, repeated button interaction, and install URL target-guild lock.
- [ ] **Step 2: Verify the relevant failure.** Run `go test ./internal/applications ./internal/discord`. Expected: missing workflow and authorization cases fail before implementation.
- [ ] **Step 3: Implement the minimum behavior.** Parse the exact command arguments; verify Discord invite metadata and target guild; post an application embed to channel `1574044677399912468` with Accept and Deny buttons; persist pending state; enforce owner identity server-side; create a one-time decision; generate an OAuth2 bot-install URL with the approved `guild_id` and guild selection disabled; add the guild to the allowlist only after the install authorization is confirmed.
- [ ] **Step 4: Verify the focused pass.** Run the focused tests. Expected: only owner decisions succeed, duplicate/replayed decisions fail safely, and generated URLs are restricted to the approved target guild.
- [ ] **Step 5: Run the affected integration check.** Run `go test ./...`. Expected: application workflow and guild-join policy tests pass together.
- [ ] **Step 6: Commit the passing deliverable.** Commit as `feat: add owner-approved guild application flow`.

## Task 3: Owner dashboard, OAuth sessions and per-guild configuration

**Files:**
- Create: `internal/dashboard/server.go`
- Create: `internal/dashboard/auth.go`
- Create: `internal/dashboard/handlers.go`
- Create: `internal/dashboard/permissions.go`
- Create: `internal/dashboard/templates/` for layout, navigation, forms and pages
- Create: `internal/dashboard/static/` for local CSS and HTMX assets
- Create: `internal/dashboard/*_test.go`
- Modify: `internal/storage/migrations/` with session, permission and configuration tables

**Interfaces:**
- `Dashboard.NewServer(deps Dependencies) http.Handler`
- `SessionStore.Create/Lookup/Revoke` uses opaque, hashed session tokens.
- `Authorizer.Can(userID, guildID, permission string) bool` checks permissions on every protected request.
- `GuildConfigService.Get/Update(ctx, guildID, patch)` scopes every configuration operation to one approved guild.

- [ ] **Step 1: Add focused failing tests.** Test OAuth state mismatch, invalid callback, session expiry/revocation, CSRF rejection, unauthenticated dashboard routes, owner-only global pages, cross-guild access denial, role permission denial, and server-side validation of settings changes.
- [ ] **Step 2: Verify the relevant failure.** Run `go test ./internal/dashboard ./internal/storage`. Expected: authentication, session and guild isolation tests fail before implementation.
- [ ] **Step 3: Implement the minimum behavior.** Build Discord OAuth login and secure sessions; add owner pages for Overview, Applications, Approved Servers, Runtime Health, Global Settings and Audit Log; add per-guild pages for Overview, Member Commands, Programming, Community, Roles/Welcome, Moderation, AutoMod, Anti-Nuke/Raid Guard, Modmail/Tickets, Logs/History, Staff Permissions and Server Configuration. Use Go templates and HTMX; do not introduce React, Node, or a frontend build chain.
- [ ] **Step 4: Verify the focused pass.** Run focused dashboard tests. Expected: unauthenticated and unauthorized requests are rejected; a user authorized for one guild cannot read or mutate another guild's settings.
- [ ] **Step 5: Run the affected integration check.** Run `go test ./...` and `go vet ./...`. Expected: dashboard and application services pass together.
- [ ] **Step 6: Commit the passing deliverable.** Commit as `feat(dashboard): add OAuth-protected owner and guild dashboard`.

## Task 4: Port Discord commands and event-driven features in parity groups

**Files:**
- Create: `internal/features/programming/`
- Create: `internal/features/community/`
- Create: `internal/features/moderation/`
- Create: `internal/features/security/`
- Create: `internal/features/modmail/`
- Create: `internal/discord/commands/`
- Create: `internal/discord/events/`
- Create: `internal/discord/embeds/`
- Create: matching `*_test.go` files alongside each feature package
- Create: `docs/command-parity.md`

**Interfaces:**
- Each feature package exposes service methods independent of Discord transport.
- Discord command handlers translate prefix/slash inputs into service calls and preserve source aliases, validation, permission checks, embeds and user-visible outcomes.
- Dashboard settings and Discord handlers call the same guild-scoped service layer; no duplicate policy logic.

- [ ] **Step 1: Add focused failing tests.** Port source regression cases for programming input bounds, ZIP traversal/size limits, static code review, JSON/YAML safety, moderation hierarchy, automod exemptions, audit-log target correlation, raid thresholds, modmail ownership/privacy, reminder persistence, role allowlists, giveaway state and guild isolation.
- [ ] **Step 2: Verify the relevant failure.** Run package-focused `go test` commands. Expected: each feature's behavior-level tests fail until its service is implemented.
- [ ] **Step 3: Implement the minimum behavior.** Port features in reviewable groups: programming; community and information; moderation and staff permissions; automod/security/raid guard; Modmail/logging; reminders/self-roles/giveaways/starboard/welcome/subscriptions. Keep dangerous anti-nuke actions conservative and require reliable audit-event correlation. Keep setup/configuration mutations in dashboard forms; retain operational member/staff commands and read-only status/history commands.
- [ ] **Step 4: Verify the focused pass.** Run tests for each feature group before moving to the next. Expected: source regression tests pass without bypassing permission or resource limits.
- [ ] **Step 5: Run the affected integration check.** Run `go test ./...`. Expected: command dispatch, feature services, storage and dashboard share consistent per-guild state.
- [ ] **Step 6: Commit each independently passing feature group.** Use focused commit messages such as `feat(programming): port developer utilities` and `feat(security): port automod and raid protection`.

## Task 5: Isolated code runner port, command parity, documentation and release verification

**Files:**
- Create: `internal/runner/` for authenticated runner API client/server integration
- Create: `runner/` for the Go runner API and bounded language execution adapters
- Create: `internal/help/catalog.go` and `internal/help/catalog_test.go`
- Create: `docs/SECURITY.md`, `docs/OPERATIONS.md`, `docs/CONFIGURATION.md`, `docs/TESTING.md`
- Modify: `README.md`, `.env.example`, CI workflow and source inventory/parity documents

**Interfaces:**
- The bot calls the runner over authenticated private HTTP; it never executes source in-process.
- Runner requests have explicit language allowlists, source/stdin/output bounds, concurrency limits and wall-time/resource ceilings.
- Help catalog entries have stable command IDs, role visibility and an explicit member/staff/owner classification.

- [ ] **Step 1: Add focused failing tests.** Test runner authentication, unsupported language, source/stdin/output limits, timeout, concurrency saturation, no-network policy configuration, unavailable-runner fail-closed behavior, help visibility, and exact member/staff command-count equality.
- [ ] **Step 2: Verify the relevant failure.** Run `go test ./internal/runner ./runner ./internal/help`. Expected: security and parity assertions fail until implementation.
- [ ] **Step 3: Implement the minimum behavior.** Port the runner control API to Go and retain the existing disposable, network-disabled execution boundary; never run user code inside the bot/dashboard process. Build a command catalog from the audited source, keep owner-only commands separate, move configuration-only commands to dashboard pages, and balance member/staff sections with real useful staff tools rather than deleting member functionality. Document any source behavior that cannot be safely or faithfully ported.
- [ ] **Step 4: Verify the focused pass.** Run focused runner/help tests. Expected: resource bounds and network isolation remain enforced; member and staff command counts are equal and owner commands are excluded from both.
- [ ] **Step 5: Run the affected integration check.** Run `go test ./...`, `go vet ./...`, `gofmt -w` on Go sources, and the race detector where supported. Expected: full test suite passes with no race reports in tested packages.
- [ ] **Step 6: Commit the passing deliverable.** Commit as `feat: complete Go edition parity and verification`.

## Unresolved product/operational decisions

1. **Owner identity and official server:** supply the global owner Discord user ID and official owner-server guild ID as private runtime configuration before enabling application intake. The application channel ID is already specified as `1574044677399912468`.
2. **OAuth callback domain:** select the final dashboard hostname before registering the exact Discord OAuth redirect URI.
3. **Runner deployment boundary:** the port will preserve a separate network-disabled execution service. Whether that service runs on the same private host or a separate disposable VM is an operational decision; it must never share the bot process or host privileges.
4. **Member/staff count policy:** the equality applies to visible help-catalog entries after configuration-only commands are moved into the dashboard; owner-only commands are a separate category. The exact catalog count is fixed after command-by-command permission audit, not inferred from decorator count.
5. **Source test environment:** the uploaded Python suite could not be collected in this environment because `discord.py` is absent. The Go port must use new Go tests and translate source regression cases rather than claiming the Python baseline passed.
