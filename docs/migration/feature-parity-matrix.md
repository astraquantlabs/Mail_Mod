# Node Migration Feature-Parity Matrix

**Source:** `astraquantlabs/Modmail-Python.bot` `main`  
**Target:** `astraquantlabs/Program_bot-` `node-port`  
**Status:** Initial static inventory; each row requires source-code and test review before parity is marked complete.

## Cog inventory

| Python source | Observed responsibility | Proposed Node destination | Port status |
|---|---|---|---|
| `bot/cogs/afk.py` | AFK state and notices | `src/modules/community/afk.ts` | Not started |
| `bot/cogs/antinuke.py` | Destructive-action detection | `src/modules/security/antinuke.ts` | Not started |
| `bot/cogs/automod.py` | Content moderation rules and actions | `src/modules/automod/` | Not started |
| `bot/cogs/code_runner.py` | External runner commands and policy | `src/modules/programming/runner-client.ts` | Not started |
| `bot/cogs/community.py` | Community interaction commands | `src/modules/community/` | Not started |
| `bot/cogs/errors.py` | Command and interaction error handling | `src/bot/errors/` | Not started |
| `bot/cogs/giveaway.py` | Giveaway lifecycle | `src/modules/community/giveaways.ts` | Not started |
| `bot/cogs/help.py` | Dynamic help and access-aware pages | `src/bot/help/` | Not started |
| `bot/cogs/housekeeping.py` | Cleanup and maintenance listeners | `src/modules/operations/housekeeping.ts` | Not started |
| `bot/cogs/info.py` | Bot, guild, member and utility information | `src/modules/information/` | Not started |
| `bot/cogs/messagelog.py` | Message and member event logs | `src/modules/logging/` | Not started |
| `bot/cogs/moderation.py` | Moderation commands and case operations | `src/modules/moderation/` | Not started |
| `bot/cogs/moderation_intelligence.py` | Moderation analytics and intelligence | `src/modules/moderation/intelligence.ts` | Not started |
| `bot/cogs/modmail.py` | Private support threads and transcripts | `src/modules/modmail/` | Not started |
| `bot/cogs/owner.py` | Owner lifecycle and diagnostics | `src/modules/owner/` | Not started |
| `bot/cogs/programming_advanced.py` | Advanced developer toolkit | `src/modules/programming/advanced/` | Not started |
| `bot/cogs/programming_tools.py` | Developer lookup and programming commands | `src/modules/programming/` | Not started |
| `bot/cogs/python_tools.py` | Python syntax/help utilities | `src/modules/programming/python.ts` | Not started |
| `bot/cogs/raidguard.py` | Join-burst and raid mode | `src/modules/security/raidguard.ts` | Not started |
| `bot/cogs/reminders.py` | Persistent reminders | `src/modules/community/reminders.ts` | Not started |
| `bot/cogs/security.py` | Security policy, audit and enforcement | `src/modules/security/` | Not started |
| `bot/cogs/selfroles.py` | Self-assignable role workflows | `src/modules/community/selfroles.ts` | Not started |
| `bot/cogs/setup_panel.py` | Server setup panel | `src/dashboard/` | Dashboard-only migration |
| `bot/cogs/staff_permissions.py` | Staff role access configuration | `src/security/staff-permissions.ts` | Dashboard-only configuration |
| `bot/cogs/starboard.py` | Starboard state and reactions | `src/modules/community/starboard.ts` | Not started |
| `bot/cogs/subscribe.py` | Subscription community workflow | `src/modules/community/subscriptions.ts` | Not started |
| `bot/cogs/tags.py` | Guild-specific reusable tags | `src/modules/community/tags.ts` | Not started |
| `bot/cogs/welcome.py` | Member welcome events | `src/modules/community/welcome.ts` | Not started |

The source tree contains 28 cog files in this listing (including `__init__.py` separately, there are 29 entries under the cog directory). The earlier archive inventory's “29 Python cog modules” count must be reconciled against the actual Git tree before release. No count is treated as final until the audit script validates it.

## Shared service inventory

| Python source | Observed responsibility | Proposed Node destination |
|---|---|---|
| `bot/services/community.py` | Community workflows | `src/modules/community/services/` |
| `bot/services/filters.py` | Shared content filters | `src/modules/automod/` |
| `bot/services/moderation.py` | Shared moderation operations | `src/modules/moderation/` |
| `bot/services/moderation_analytics.py` | Moderation metrics | `src/modules/moderation/intelligence.ts` |
| `bot/services/provision.py` | Provisioning/install workflow | `src/modules/install/` |
| `bot/services/security_audit.py` | Security audit persistence/queries | `src/modules/security/` |
| `bot/services/security_enforcement.py` | Security response policy | `src/modules/security/` |
| `bot/services/security_engine.py` | Security event analysis | `src/modules/security/` |
| `bot/services/security_policy.py` | Security configuration | `src/modules/security/` |
| `bot/services/selfroles.py` | Self-role rules | `src/modules/community/selfroles.ts` |
| `bot/services/staff_permissions.py` | Staff access decisions | `src/security/staff-permissions.ts` |
| `bot/services/starboard.py` | Starboard business logic | `src/modules/community/starboard.ts` |
| `bot/services/programming/**` | Programming providers and toolkit | `src/modules/programming/` |

## Code runner boundary

The Python repository has a separate `runner/` service with API models, sandbox engine, language adapters, and Docker images for C, C++, Java, JavaScript, and Python. The Node bot must call a separately operated runner over authenticated TLS/private networking. No `eval`, local shell execution, or child-process fallback may execute user source inside the bot/API process. Runner deployment remains a separate security review and is not part of the bot-host process.

## Test inventory

Observed Python test files to use as behavioral references:

- `tests/test_advanced_programming.py`
- `tests/test_antinuke.py`
- `tests/test_automod.py`
- `tests/test_branding.py`
- `tests/test_code_runner.py`
- `tests/test_community.py`
- `tests/test_config.py`
- `tests/test_execution_providers.py`
- `tests/test_filters.py`
- `tests/test_help_pages.py`
- `tests/test_moderation_analytics.py`
- `tests/test_moderation_order.py`
- `tests/test_modmail_mapping.py`
- `tests/test_programming_toolkit.py`
- `tests/test_provision.py`
- `tests/test_python_tools.py`
- `tests/test_raidguard.py`
- `tests/test_reliability.py`
- `tests/test_runner_docs.py`
- `tests/test_security_audit.py`
- `tests/test_security_commands.py`
- `tests/test_security_enforcement.py`
- `tests/test_security_engine.py`
- `tests/test_security_policy.py`
- `tests/test_selfroles.py`
- `tests/test_sharding.py`
- `tests/test_smoke.py`
- `tests/test_sqlite_store.py`
- `tests/test_staff_permissions.py`
- `tests/test_starboard_service.py`
- `tests/test_store.py`
- `tests/runner/test_docker_integration.py`
- `tests/runner/test_language_adapters.py`
- `tests/runner/test_runner_api.py`
- `tests/runner/test_runner_security.py`

The Python test suite was not runnable in the earlier inspection environment because `discord.py` was missing. These are specifications to port, not evidence of a passing test suite.

## Existing Go WIP inventory

Observed Go packages:
- `internal/access`
- `internal/applications`
- `internal/automod`
- `internal/commands`
- `internal/config`
- `internal/dashboard`
- `internal/discord`
- `internal/domain`
- `internal/moderation`
- `internal/modmail`
- `internal/redisstore`
- `internal/storage`
- `internal/supabase`
- Entry point: `cmd/programmingbot`

Go implementation status says the gateway, initial command registry, auth/dashboard foundations, install workflow, PostgreSQL storage, and early moderation are written, but not all latest changes have been built/run or integration-tested. Full AutoMod, anti-nuke/raid, Modmail, code runner, feature parity, full dashboard, OAuth E2E, and RLS integration remain unverified or incomplete.

## Policy mapping

- Prefix and slash adapters must call one shared command handler and one authorization policy.
- Server setup, AutoMod/security configuration, moderation settings, staff permission settings, and other server configuration are dashboard-only.
- The `!mod @user` operational command is limited to the guild owner, Manage Server members, and dashboard-configured staff roles.
- Community commands default to staff-only; dashboard may enable safe member-facing self-service commands per guild.
- Read-only programming tools remain member-accessible according to the approved command policy.
- Help pages must separate public, staff, and owner commands.
- Do not port commands that the approved command policy explicitly removes.
