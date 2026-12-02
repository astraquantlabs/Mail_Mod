# Programming Bot Go-to-Node Migration Implementation Plan

> **For agentic workers:** Use the host's available task-by-task implementation workflow. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port the private Programming Bot from the current Go implementation to a tested Node.js + strict TypeScript application without losing features, tenant isolation, or existing Supabase data.

**Architecture:** Build on `node-port`, preserving `go-port` as the reference and rollback branch. Use one resource-conscious Node process initially, with isolated Discord, Fastify, dashboard, module, security, and storage boundaries. Port behavior from both the Go WIP and the audited Python source; keep submitted-code execution in a separate sandbox service.

**Tech Stack:** Node.js LTS, TypeScript strict mode, discord.js, Fastify, PostgreSQL via `pg`, Upstash Redis via `redis`, Zod, Node.js built-in test runner, ESLint, Prettier, GitHub Actions.

## Global Constraints

- Preserve repository name `Program_bot-` and keep `go-port` unchanged.
- Implement only on `node-port`; no force-push or branch deletion.
- Preserve all existing Supabase data. Review migrations before changes; use additive migrations and test against non-production data. Production migration application requires separate approval.
- Reuse the existing Supabase and Upstash services; never commit or request secrets in chat.
- Keep approval-only guild installation, owner approval/denial, guild revocation, and strict per-guild isolation.
- Dashboard-only setup and security configuration must not become staff chat commands.
- Prefix `!` and slash `/` commands share the same application logic and authorization.
- Preserve feature behavior from the Python source archive and Go WIP; verify source behavior rather than relying on README summaries.
- Keep user-submitted code out of the bot/API process. A code runner requires an independently reviewed sandbox and separate deployment approval.
- Target the existing constrained Heaven Cloud(e) host. Measure actual memory/CPU use; do not claim capacity without load evidence.
- Do not deploy or expose the bot publicly without separate approval.
- Use TDD for behavior changes. Each task must show a failing focused test before implementation and a passing focused test afterward.
- Do not claim tests, builds, migrations, or deployment succeeded unless actual output confirms it.

---

## Repository findings used by this plan

Observed on `go-port`:
- Go entry point: `cmd/programmingbot/main.go`.
- Existing packages: `internal/access`, `applications`, `automod`, `commands`, `config`, `dashboard`, `discord`, `domain`, `moderation`, `modmail`, `redisstore`, `storage`, and `supabase`.
- Existing SQL migrations: `supabase/migrations/001_initial_schema.sql` and `202612010001_initial_schema.sql` through `202612020006_active_guild_membership_rls.sql`.
- Existing CI: `.github/workflows/go.yml`; it only targets `go-port` pushes and PRs to `main`/`go-port`.
- Existing implementation status explicitly says latest Go code has not all been built/run and lists significant missing integrations/features.
- Existing `docs/source-inventory.md` records the Python source archive and separate Docker-based code runner. The current Git tree has 28 functional cog files (plus `__init__.py`) and 35 test files.
- Python source paths include `bot/cogs/automod.py`, `antinuke.py`, `raidguard.py`, `modmail.py`, `moderation.py`, `programming_advanced.py`, `programming_tools.py`, `python_tools.py`, `code_runner.py`, community feature cogs, and `runner/`.
- The Python source archive's tests could not be collected in the earlier inspection environment because `discord.py` was unavailable. Treat source tests as behavioral references, not passing verification.

Proposed Node paths below are new unless stated otherwise.

## Task 0: Complete the source and migration audit

**Files:**
- Read: `docs/source-inventory.md`
- Read: `docs/IMPLEMENTATION_STATUS.md`
- Read: `docs/ARCHITECTURE.md`
- Read: `docs/OWNER_SETUP.md`
- Read: `supabase/migrations/*.sql`
- Read: `internal/**/*.go` and matching Go tests
- Read: `bot/cogs/*.py`, `bot/services/**/*.py`, `tests/*.py` in `astraquantlabs/Modmail-Python.bot`
- Create: `docs/migration/feature-parity-matrix.md`
- Create: `docs/migration/database-schema-inventory.md`
- Create: `docs/migration/source-manifest.json`
- Create: `scripts/audit-inventory.mjs`
- Create: `scripts/audit-inventory.test.mjs`

**Interfaces:**
- Produces a feature matrix with source path, observable behavior, permission policy, persistence needs, Node destination module, and parity test reference.
- Produces a schema inventory with table, indexes, RLS policies, triggers, migration order, and known application dependencies.

- [ ] **Step 1: Add audit completeness checks**
  
  Create a small script/test that validates every discovered Python cog and every Go package is represented in the inventory. The test must fail when a source module is omitted and report the missing path.

- [ ] **Step 2: Verify the audit check fails on an intentionally omitted fixture**
  
  Run: `node --test scripts/audit-inventory.test.mjs`  
  Expected: the fixture missing one source module fails with the exact missing path.

- [ ] **Step 3: Build the inventories from observed repository contents**
  
  Record every Python cog/service and each relevant source test group. Inspect every SQL migration in filename order. Record command names, aliases, permission checks, settings mutations, event listeners, data models, and external service dependencies. Do not copy secrets or environment values.

- [ ] **Step 4: Verify inventory completeness**
  
  Run: `node --test scripts/audit-inventory.test.mjs` and `node scripts/audit-inventory.mjs`  
  Expected: unit tests pass and the CLI reports every manifest source path found in the parity matrix.

- [ ] **Step 5: Review migration safety**
  
  Compare duplicate/overlapping initial schema migrations and document which are historical versus active. Identify tables whose policies assume Supabase Auth JWT claims and determine how Node request identity is propagated without bypassing RLS.

- [ ] **Step 6: Commit the audit**
  
  Commit only the audit script, tests, and inventory documents with message `docs: audit Go and Python feature parity`.

## Task 1: Node project foundation and configuration

**Files:**
- Create: `package.json`
- Create: `package-lock.json`
- Create: `tsconfig.json`
- Create: `eslint.config.js`
- Create: `.prettierrc.json`
- Create: `.node-version`
- Create: `.env.example`
- Create: `src/config/env.ts`
- Create: `src/config/env.test.ts`
- Create: `src/shared/errors.ts`
- Create: `src/shared/logger.ts`
- Create: `src/index.ts`
- Create: `.github/workflows/node.yml`
- Modify: `.gitignore`

**Interfaces:**
- `loadConfig(env: NodeJS.ProcessEnv): AppConfig` returns validated immutable runtime configuration or throws a typed configuration error listing missing/invalid variable names without printing values.
- `AppConfig` contains app environment, Discord token/application/owner IDs, host port, public base URL, allowed origins, cookie/session settings, Supabase URL/publishable key/database URL, Redis URL, runner URL/key, log level, and bounded shutdown/HTTP timeout values.
- `createLogger(level)` returns a structured logger with redaction for keys matching token, secret, password, authorization, cookie, and API-key patterns.

- [ ] **Step 1: Add failing configuration tests**
  
  Test valid development config; missing Discord token; malformed snowflakes; invalid URL schemes; production Redis without TLS; weak/equal session and CSRF secrets; invalid port; invalid log level; and production cookies without Secure. Assert errors never include secret values.

- [ ] **Step 2: Verify RED**
  
  Run: `npm ci && npm run test -- src/config/env.test.ts`  
  Expected: test runner starts and fails because `src/config/env.ts` does not exist.

- [ ] **Step 3: Implement the minimum foundation**
  
  Pin mutually compatible dependencies and lock them. Enable `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, and `noImplicitOverride`. Parse and validate environment values with Zod. Use host `PORT`, defaulting to 8080 only for local development, and bind HTTP to `0.0.0.0`. Never load or log secrets from files in production. Add structured log redaction and process-level fatal-error handling that exits non-zero after logging a sanitized error.

- [ ] **Step 4: Verify GREEN**
  
  Run: `npm run test -- src/config/env.test.ts`  
  Expected: all configuration tests pass.

- [ ] **Step 5: Run static checks**
  
  Run: `npm run typecheck && npm run lint && npm run format:check && npm run build`  
  Expected: strict compilation, lint, formatting, and build complete with exit code 0.

- [ ] **Step 6: Commit**
  
  Commit foundation files only with message `build: add strict TypeScript application foundation`.

## Task 2: PostgreSQL and Redis infrastructure adapters

**Files:**
- Create: `src/store/postgres.ts`
- Create: `src/store/postgres.test.ts`
- Create: `src/store/redis.ts`
- Create: `src/store/redis.test.ts`
- Create: `src/store/health.ts`
- Create: `src/store/health.test.ts`
- Create: `src/shared/disposable.ts`
- Read: all existing SQL migrations before any new SQL is authored

**Interfaces:**
- `createPostgresPool(config): Pool` creates a bounded `pg` pool with TLS settings and safe connection/error handling.
- `withGuildTransaction(guildId, operation)` establishes a transaction and applies the verified RLS identity context before any tenant-scoped query. It must reject missing/invalid guild identity and always rollback on callback failure.
- `createRedisClient(config)` creates a TLS-enabled production Redis client with bounded reconnect behavior.
- `checkDependencies()` reports PostgreSQL and Redis readiness independently without exposing connection strings.

- [ ] **Step 1: Add failing adapter tests**
  
  Verify pool bounds and TLS configuration; database errors are sanitized; transaction rollback occurs on failure; tenant context cannot leak between pooled connections; Redis production rejects plaintext; Redis reconnect attempts are bounded; health checks distinguish ready, degraded, and unavailable states.

- [ ] **Step 2: Verify RED**
  
  Run: `npm run test -- src/store`  
  Expected: tests fail because adapters are absent.

- [ ] **Step 3: Implement adapters**
  
  Use `pg` and `redis` clients with explicit connect/close lifecycle. Before enabling tenant operations, prove the exact Supabase role/JWT-claim strategy against a non-production project. Use transaction-local settings only; never rely on session-global role or claim state. If the service credential bypasses RLS, do not represent application filters as RLS enforcement: implement a verified user-scoped path or stop and document the blocker. Use parameterized SQL exclusively.

- [ ] **Step 4: Verify GREEN**
  
  Run: `npm run test -- src/store`  
  Expected: unit tests pass using real in-process fakes or test containers where practical.

- [ ] **Step 5: Run integration tests**
  
  Run: `npm run test:integration -- src/store`  
  Expected: PostgreSQL transaction/rollback and RLS identity isolation pass against an isolated test database; Redis TLS and lifecycle checks pass against an isolated test instance. No production connection is used.

- [ ] **Step 6: Commit**
  
  Commit adapters and tests with message `feat: add PostgreSQL and Redis adapters`.

## Task 3: Discord gateway and shared command runtime

**Files:**
- Create: `src/bot/client.ts`
- Create: `src/bot/gateway.ts`
- Create: `src/bot/events/ready.ts`
- Create: `src/bot/events/guildCreate.ts`
- Create: `src/bot/events/messageCreate.ts`
- Create: `src/bot/commands/types.ts`
- Create: `src/bot/commands/registry.ts`
- Create: `src/bot/commands/registry.test.ts`
- Create: `src/bot/commands/prefix.ts`
- Create: `src/bot/interactions/dispatch.ts`
- Create: `src/bot/authorization/command-access.ts`
- Create: `src/bot/authorization/command-access.test.ts`
- Create: `src/bot/guild-allowlist.ts`
- Create: `src/bot/guild-allowlist.test.ts`

**Interfaces:**
- `CommandDefinition` declares canonical name, aliases, description, prefix handler, slash schema/handler, and access policy.
- `registerCommand(definition)` validates canonical names and aliases atomically; collision leaves registry unchanged.
- `authorizeCommand(context, policy)` returns a typed allow/deny result shared by prefix and slash dispatch.
- Prefix and slash adapters normalize transport inputs into one `CommandContext` and invoke the same domain handler.

- [ ] **Step 1: Add failing registry/access tests**
  
  Cover alias collisions, duplicate names, atomic registration, unknown commands, bot permissions, guild owner, Manage Server, configured staff roles, member access, DM rejection for guild-only commands, and identical access decisions across prefix/slash transports.

- [ ] **Step 2: Verify RED**
  
  Run: `npm run test -- src/bot/commands src/bot/authorization`  
  Expected: tests fail because registry and policy modules are absent.

- [ ] **Step 3: Implement shared runtime**
  
  Use discord.js intents only where source behavior requires them. Ignore bot-authored messages in prefix dispatch; parse the configured prefix without executing partial matches; safely handle unknown commands and malformed arguments. Register slash commands from the same definitions. Do not sync global slash commands automatically in production; use a controlled registration command/script and test guild first. On guildCreate, check the server allowlist; reject unapproved guilds and leave without leaking applicant data.

- [ ] **Step 4: Verify GREEN**
  
  Run: `npm run test -- src/bot/commands src/bot/authorization`  
  Expected: all registry, dispatch, and authorization tests pass.

- [ ] **Step 5: Run Discord adapter integration tests**
  
  Run: `npm run test:integration -- src/bot`  
  Expected: mocked Discord transport tests prove prefix/slash parity and unauthorized-guild rejection without contacting real Discord.

- [ ] **Step 6: Commit**
  
  Commit command runtime with message `feat: add shared Discord command runtime`.

## Task 4: HTTP server, OAuth, dashboard session, and tenant authorization

**Files:**
- Create: `src/api/server.ts`
- Create: `src/api/routes/health.ts`
- Create: `src/api/routes/auth.ts`
- Create: `src/api/routes/guilds.ts`
- Create: `src/api/middleware/session.ts`
- Create: `src/api/middleware/csrf.ts`
- Create: `src/api/middleware/origin.ts`
- Create: `src/dashboard/pages/index.ts`
- Create: `src/dashboard/pages/guild.ts`
- Create: `src/security/oauth.ts`
- Create: `src/security/session.ts`
- Create: `src/security/tenant.ts`
- Create: `src/security/tenant.test.ts`
- Create: `src/security/session.test.ts`
- Create: `src/api/server.test.ts`

**Interfaces:**
- `createHttpServer(config, dependencies)` registers routes and returns a Fastify instance with explicit close lifecycle.
- `requireSession(request)` resolves a validated server-side session or returns 401.
- `requireGuildAccess(user, guildId, action)` verifies owner/admin/staff authorization for the exact guild.
- OAuth service exposes begin, callback, refresh, and logout operations with one-time state validation.

- [ ] **Step 1: Add failing HTTP/security tests**
  
  Test health/readiness statuses; OAuth state mismatch/replay; invalid callback; session expiry; cookie flags; CSRF missing/invalid; disallowed origin; open redirect attempts; cross-guild ID substitution; member without Manage Server; configured staff access; owner-only routes.

- [ ] **Step 2: Verify RED**
  
  Run: `npm run test -- src/api src/security`  
  Expected: tests fail because API/security modules are absent.

- [ ] **Step 3: Implement API and lightweight dashboard**
  
  Port existing Supabase Discord OAuth flow after auditing current Go auth code and actual provider configuration. Keep cookies HttpOnly, Secure in production, and appropriately SameSite. Store only opaque session identifiers or authenticated encrypted session data; never put access tokens in browser-readable storage. Use CSRF tokens for state-changing requests. Validate redirect targets against configured origins. Use request-scoped identity for database access and preserve RLS. Dashboard settings writes must use explicit per-guild authorization and audit records.

- [ ] **Step 4: Verify GREEN**
  
  Run: `npm run test -- src/api src/security`  
  Expected: all HTTP/auth/session/tenant tests pass.

- [ ] **Step 5: Run integration tests**
  
  Run: `npm run test:integration -- src/api src/security`  
  Expected: OAuth flow works against a local provider stub and database RLS tests prove two users cannot read or modify each other's guild data.

- [ ] **Step 6: Commit**
  
  Commit API/security foundation with message `feat: add authenticated dashboard API`.

## Task 5: Approval-only installation and owner controls

**Files:**
- Create: `src/modules/install/application-service.ts`
- Create: `src/modules/install/invite-verifier.ts`
- Create: `src/modules/install/application-service.test.ts`
- Create: `src/modules/install/invite-verifier.test.ts`
- Create: `src/api/routes/owner.ts`
- Create: `src/bot/commands/owner.ts`
- Create: additive SQL migration only if the audit proves one is necessary

**Interfaces:**
- `submitApplication(input)`, `verifyInvite(input)`, `approveApplication(id, ownerId)`, `denyApplication(id, ownerId)`, and `revokeGuild(guildId, ownerId)`.
- All state transitions write audit events transactionally and are idempotent for repeated approval/denial requests.

- [ ] **Step 1: Add failing lifecycle tests**
  
  Cover expired invite, invalid guild, forged member-count claim, reused approval, expired approval, duplicate application, unauthorized approver, repeated decision, revoked guild reconnect, and owner audit trail.

- [ ] **Step 2: Verify RED**
  
  Run: `npm run test -- src/modules/install`  
  Expected: missing service tests fail.

- [ ] **Step 3: Implement**
  
  Preserve existing approval-only flow and application channel environment setting. Treat applicant data as untrusted; verify invite metadata through Discord where permissions allow. Use expiring, single-use approval state and transactionally persist state/audit. Owner dashboard and owner-only bot controls use the same service.

- [ ] **Step 4: Verify GREEN**
  
  Run: `npm run test -- src/modules/install`  
  Expected: all state-transition and authorization tests pass.

- [ ] **Step 5: Run persistence integration tests**
  
  Run: `npm run test:integration -- src/modules/install`  
  Expected: concurrent duplicate decisions produce one valid state transition and corresponding audit event.

- [ ] **Step 6: Commit**
  
  Commit with message `feat: port approval-only guild installation`.

## Task 6: Moderation domain and staff operations

**Files:**
- Create: `src/modules/moderation/domain/case.ts`
- Create: `src/modules/moderation/service.ts`
- Create: `src/modules/moderation/repository.ts`
- Create: `src/modules/moderation/commands.ts`
- Create: `src/modules/moderation/service.test.ts`
- Create: `src/modules/moderation/repository.integration.test.ts`
- Create: additive migrations only if required by schema inventory

**Interfaces:**
- Typed operations for warn, note, case history, kick, ban, timeout, unban, purge, case update/reversal, and appeal workflow where supported by verified source behavior.
- Every operation requires guild-scoped actor context and emits a durable audit event.

- [ ] **Step 1: Port behavior tests first**
  
  Port cases from Go tests and Python moderation tests. Cover missing reason, invalid duration, self-target, bot target, hierarchy violation, insufficient bot permission, duplicate action, Discord API failure, case state transitions, cross-guild lookup, and audit atomicity.

- [ ] **Step 2: Verify RED**
  
  Run: `npm run test -- src/modules/moderation`  
  Expected: behavior tests fail because module is absent.

- [ ] **Step 3: Implement domain/service/repository**
  
  Keep Discord side effects separate from persistence. Persist intent/result accurately; never mark a case successful before Discord confirms the action. Use idempotency keys for retried requests. A failed Discord action must not be recorded as a successful moderation action.

- [ ] **Step 4: Verify GREEN**
  
  Run: `npm run test -- src/modules/moderation`  
  Expected: domain/service tests pass.

- [ ] **Step 5: Run database and Discord adapter tests**
  
  Run: `npm run test:integration -- src/modules/moderation`  
  Expected: guild isolation and failure/retry behavior pass.

- [ ] **Step 6: Commit**
  
  Commit with message `feat: port moderation and case management`.

## Task 7: Layered AutoMod

**Files:**
- Create: `src/modules/automod/normalization.ts`
- Create: `src/modules/automod/detectors.ts`
- Create: `src/modules/automod/pipeline.ts`
- Create: `src/modules/automod/policy.ts`
- Create: `src/modules/automod/actions.ts`
- Create: `src/modules/automod/audit.ts`
- Create: `src/modules/automod/pipeline.test.ts`
- Create: `src/modules/automod/normalization.test.ts`
- Create: `src/modules/automod/false-positive.test.ts`

**Interfaces:**
- `evaluateMessage(message, guildPolicy): DetectionResult` returns independent detector findings, confidence/severity, matched evidence category, and recommended action; it does not itself perform Discord actions.
- `applyAutomodAction(result, context)` applies only policy-authorized actions and writes an audit record.

- [ ] **Step 1: Add failing detection/regression tests**
  
  Include obvious prohibited content, benign substrings, code blocks, URLs, repeated messages, flooding, mention abuse, invite links, Unicode confusables, punctuation substitutions, zero-width characters, and spaced text including the user-specified evasion patterns. Include multilingual and programming-context false-positive fixtures.

- [ ] **Step 2: Verify RED**
  
  Run: `npm run test -- src/modules/automod`  
  Expected: tests fail because the pipeline is absent.

- [ ] **Step 3: Implement layered detection**
  
  Normalize Unicode consistently while retaining original content for audit. Run independent detectors rather than one giant regex. Separate detection confidence from action severity. Use conservative thresholds, exemptions, staff review paths, per-guild policy, rate limits, and recoverable action decisions. Do not promise zero false positives or zero blind spots.

- [ ] **Step 4: Verify GREEN**
  
  Run: `npm run test -- src/modules/automod`  
  Expected: all positive, negative, evasion, and false-positive cases pass.

- [ ] **Step 5: Run event/action integration tests**
  
  Run: `npm run test:integration -- src/modules/automod`  
  Expected: audit persistence and action failures are handled without falsely recording success.

- [ ] **Step 6: Commit**
  
  Commit with message `feat: add layered automoderation pipeline`.

## Task 8: Anti-nuke, anti-raid, and security policy

**Files:**
- Create: `src/modules/security/antinuke.ts`
- Create: `src/modules/security/raidguard.ts`
- Create: `src/modules/security/policy.ts`
- Create: `src/modules/security/audit-correlation.ts`
- Create: `src/modules/security/antinuke.test.ts`
- Create: `src/modules/security/raidguard.test.ts`
- Create: `src/modules/security/recovery.test.ts`

**Interfaces:**
- `evaluateSecurityEvent(event, policy, recentEvents)` returns a risk decision with evidence and recommended response.
- `applySecurityResponse(decision, context)` executes only explicitly configured, permission-safe, recoverable responses.

- [ ] **Step 1: Add failing security tests**
  
  Cover legitimate admin bursts, suspicious destructive event sequences, audit-log delay/missing actor, bot's own actions, owner exemption policy, threshold boundaries, duplicate events, join bursts, false positives, and recovery after a mistaken trigger.

- [ ] **Step 2: Verify RED**
  
  Run: `npm run test -- src/modules/security`  
  Expected: missing security engine tests fail.

- [ ] **Step 3: Implement correlation and guarded responses**
  
  Correlate Discord audit events with actor and target; tolerate missing or delayed audit data; use bounded event windows and deduplication. Prefer alert/quarantine/restrict actions over irreversible destructive actions. Never automatically punish the server owner. Record why a decision was made and how to recover.

- [ ] **Step 4: Verify GREEN**
  
  Run: `npm run test -- src/modules/security`  
  Expected: all risk classification and safety guard tests pass.

- [ ] **Step 5: Run Discord audit integration tests**
  
  Run: `npm run test:integration -- src/modules/security`  
  Expected: delayed/missing audit events do not trigger unsupported destructive actions.

- [ ] **Step 6: Commit**
  
  Commit with message `feat: port anti-nuke and raid protection`.

## Task 9: Modmail and private support workflows

**Files:**
- Create: `src/modules/modmail/service.ts`
- Create: `src/modules/modmail/discord-adapter.ts`
- Create: `src/modules/modmail/transcripts.ts`
- Create: `src/modules/modmail/service.test.ts`
- Create: `src/modules/modmail/privacy.test.ts`

**Interfaces:**
- `openThread(userId, guildId)`, `replyToThread(threadId, staffContext, content)`, `closeThread(threadId, actorContext)`, `blockUser(userId, guildId)`, and `createTranscript(threadId, actorContext)`.
- All reads/transcripts require explicit guild and staff authorization.

- [ ] **Step 1: Add failing lifecycle/privacy tests**
  
  Cover one active thread per configured policy, duplicate open requests, staff reply delivery failure, close/reopen, blocked user, unauthorized transcript retrieval, cross-guild transcript ID substitution, and deleted source messages.

- [ ] **Step 2: Verify RED**
  
  Run: `npm run test -- src/modules/modmail`  
  Expected: tests fail because the module is absent.

- [ ] **Step 3: Implement**
  
  Preserve source thread mapping and channel permissions. Never expose private thread contents to unrelated staff or guilds. Escape/limit user-provided content in embeds and transcripts. Store transcript metadata and content under guild-scoped access controls.

- [ ] **Step 4: Verify GREEN**
  
  Run: `npm run test -- src/modules/modmail`  
  Expected: service and privacy tests pass.

- [ ] **Step 5: Run Discord adapter tests**
  
  Run: `npm run test:integration -- src/modules/modmail`  
  Expected: channel creation, message routing, and transcript access checks pass using a Discord API test double.

- [ ] **Step 6: Commit**
  
  Commit with message `feat: port private Modmail workflows`.

## Task 10: Programming tools and isolated code runner integration

**Files:**
- Create: `src/modules/programming/providers/github.ts`
- Create: `src/modules/programming/providers/pypi.ts`
- Create: `src/modules/programming/providers/stackoverflow.ts`
- Create: `src/modules/programming/tools.ts`
- Create: `src/modules/programming/tools.test.ts`
- Create: `src/modules/programming/runner-client.ts`
- Create: `src/modules/programming/runner-client.test.ts`
- Create: `docs/runner-integration.md`
- Read: `runner/README.md`, `runner/api/main.py`, `runner/api/models.py`, `runner/sandbox/engine.py`, language adapters, and runner security tests from the Python source.

**Interfaces:**
- Provider functions return typed, bounded results and typed upstream errors.
- `executeCode(request, actorContext)` calls only an authenticated external runner endpoint; no local process execution, shell interpolation, or eval is allowed.

- [ ] **Step 1: Add failing provider/runner tests**
  
  Cover upstream timeout, rate limit, malformed response, oversized response, invalid query, unavailable provider, unauthorized runner call, expired runner key, and runner timeout.

- [ ] **Step 2: Verify RED**
  
  Run: `npm run test -- src/modules/programming`  
  Expected: tests fail because providers and runner client are absent.

- [ ] **Step 3: Implement read-only tools and runner client**
  
  Use official/public provider APIs where available, explicit request timeouts, bounded payload sizes, URL validation, and response sanitization. Runner client must use authenticated TLS in production and pass a validated request to the isolated runner. Do not build a local code execution fallback.

- [ ] **Step 4: Verify GREEN**
  
  Run: `npm run test -- src/modules/programming`  
  Expected: provider and runner client tests pass.

- [ ] **Step 5: Run runner contract tests**
  
  Run: `npm run test:integration -- src/modules/programming`  
  Expected: mocked runner contract tests verify authentication, limits, response schema, and failure behavior. Real runner deployment remains disabled pending separate sandbox review.

- [ ] **Step 6: Commit**
  
  Commit with message `feat: port programming tools and runner client`.

## Task 11: Community features and games

**Files:**
- Create: `src/modules/community/afk.ts`
- Create: `src/modules/community/reminders.ts`
- Create: `src/modules/community/tags.ts`
- Create: `src/modules/community/giveaways.ts`
- Create: `src/modules/community/starboard.ts`
- Create: `src/modules/community/welcome.ts`
- Create: `src/modules/community/selfroles.ts`
- Create: `src/modules/community/subscriptions.ts`
- Create: `src/modules/games/trivia.ts`
- Create: `src/modules/games/word-puzzle.ts`
- Create: `src/modules/games/tictactoe.ts`
- Create: `src/modules/games/connect-four.ts`
- Create: `src/modules/games/word-guess.ts`
- Create matching unit tests for every service.

**Interfaces:**
- Each feature exposes a domain service with guild-scoped persistence and separate Discord command/event adapters.
- Games expose deterministic state transition functions and reject invalid/out-of-turn moves.

- [ ] **Step 1: Add failing service tests**
  
  Cover persistence across restart, duplicate scheduling, timezone boundaries, reminder delivery failure/retry, giveaway eligibility and winner selection, starboard threshold transitions, role hierarchy, tag permission checks, and game turn/state invariants.

- [ ] **Step 2: Verify RED**
  
  Run: `npm run test -- src/modules/community src/modules/games`  
  Expected: service tests fail because modules are absent.

- [ ] **Step 3: Implement**
  
  Port only features confirmed in the source inventory. Store durable schedules and feature state in PostgreSQL; use Redis only for ephemeral coordination. Apply role hierarchy and guild-specific authorization. Make random selection testable through injected randomness.

- [ ] **Step 4: Verify GREEN**
  
  Run: `npm run test -- src/modules/community src/modules/games`  
  Expected: all deterministic feature tests pass.

- [ ] **Step 5: Run persistence/Discord integration tests**
  
  Run: `npm run test:integration -- src/modules/community src/modules/games`  
  Expected: restart persistence and Discord adapter behavior pass.

- [ ] **Step 6: Commit**
  
  Commit with message `feat: port community utilities and games`.

## Task 12: Owner dashboard feature pages and settings policy

**Files:**
- Create: `src/dashboard/routes/overview.ts`
- Create: `src/dashboard/routes/moderation.ts`
- Create: `src/dashboard/routes/automod.ts`
- Create: `src/dashboard/routes/security.ts`
- Create: `src/dashboard/routes/modmail.ts`
- Create: `src/dashboard/routes/staff.ts`
- Create: `src/dashboard/routes/audit.ts`
- Create: `src/dashboard/routes/installations.ts`
- Create: `src/dashboard/views/*.ts`
- Create: `src/dashboard/dashboard.test.ts`
- Create: `src/dashboard/settings-authorization.test.ts`

**Interfaces:**
- Dashboard routes call the same domain services used by commands.
- Every mutation accepts a validated guild-scoped DTO, checks the user's role/owner access, and emits an audit event.

- [ ] **Step 1: Add failing page/access tests**
  
  Cover page access by owner, guild administrator, configured staff, and ordinary member; settings mutation authorization; CSRF; cross-guild request tampering; validation errors; and audit event creation.

- [ ] **Step 2: Verify RED**
  
  Run: `npm run test -- src/dashboard`  
  Expected: tests fail because feature pages are absent.

- [ ] **Step 3: Implement**
  
  Provide more than five useful pages covering overview, moderation, AutoMod, security, Modmail, staff, audit, and installation management. Configuration mutations remain dashboard-only. Keep HTML escaped and forms accessible; never expose raw secrets. Use per-feature forms rather than an unrestricted JSON settings editor.

- [ ] **Step 4: Verify GREEN**
  
  Run: `npm run test -- src/dashboard`  
  Expected: page, authorization, validation, and audit tests pass.

- [ ] **Step 5: Run HTTP integration tests**
  
  Run: `npm run test:integration -- src/dashboard`  
  Expected: authenticated flows pass and unauthorized requests return the correct 401/403 response without changing state.

- [ ] **Step 6: Commit**
  
  Commit with message `feat: complete owner and guild dashboard`.

## Task 13: Operations, documentation, and release verification

**Files:**
- Create: `Dockerfile` only if host packaging requires it
- Create: `docs/OPERATIONS.md`
- Create: `docs/SECURITY_MODEL.md`
- Create: `docs/TESTING.md`
- Modify: `README.md`
- Modify: `.github/workflows/node.yml`
- Modify: `.env.example`
- Create: `tests/load/` only for reproducible load scenarios

**Interfaces:**
- `/healthz` reports process liveness.
- `/readyz` reports readiness of required dependencies without disclosing secrets.
- Startup/shutdown hooks close Discord, Fastify, PostgreSQL, and Redis cleanly.

- [ ] **Step 1: Add failing operations tests**
  
  Cover startup with missing required config, dependency outage, graceful SIGTERM, repeated shutdown, HTTP readiness, and sanitized logs.

- [ ] **Step 2: Verify RED**
  
  Run: `npm run test -- tests/operations`  
  Expected: operations tests fail where lifecycle hooks are missing.

- [ ] **Step 3: Implement operational lifecycle and docs**
  
  Document exact environment variables, Heaven Cloud(e) startup command, permissions/intents, OAuth setup, Supabase migration procedure, Upstash TLS, backup/recovery, health checks, and rollback to the preserved Go branch. Do not include real credentials.

- [ ] **Step 4: Verify GREEN**
  
  Run: `npm run test -- tests/operations`  
  Expected: lifecycle and health tests pass.

- [ ] **Step 5: Run final release gate**
  
  Run: `npm ci && npm run format:check && npm run lint && npm run typecheck && npm test && npm run test:integration && npm run build`  
  Expected: all configured checks exit 0; CI on the candidate commit is green. Run load tests against a staging environment and record CPU/RAM measurements. Verify RLS using two distinct test users and two test guilds. Verify migrations against a disposable database snapshot. No production deploy or production migration is performed.

- [ ] **Step 6: Commit release documentation**
  
  Commit with message `docs: document Node deployment and release verification`.

---

## Unresolved external decisions

The approved design settles the implementation direction. The following cannot be truthfully finalized from repository source alone and must be resolved using non-production evidence during the relevant task:

1. The exact Supabase database role and JWT-claim propagation method that preserves RLS for Node's PostgreSQL connections. If it cannot be proven, the implementation must stop short of claiming RLS enforcement and use a verified Supabase user-scoped access path.
2. Actual Heaven Cloud(e) memory, CPU, process, and disk limits at implementation time. These determine pool sizes, concurrency, and whether any dashboard assets need external hosting.
3. The exact feature parity and command inventory after auditing all current source files and tests; the existing inventory is a starting record and may be incomplete.
4. Whether the external isolated runner is available and independently approved for deployment. Until then, code execution remains unavailable in the Node bot.

No other product choice is required to begin Task 0 and Task 1.
