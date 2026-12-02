# Discord command and dashboard access policy

Status: approved requirements for the private Go edition.

## Authority and configuration

The dashboard is the only interface for server configuration. There are no Discord command groups for configuration under `!auto-moderation`, `!security`, or `!setup`; those are dashboard sections, not command namespaces.

Dashboard configuration access requires either:
- the Discord server owner; or
- a server member with Discord's Manage Server permission.

Every request must also verify the authenticated dashboard identity, approved and installed guild, and guild-scoped authorization. A client-supplied guild ID is never authorization. Server staff roles configured by an authorized manager grant access only to the staff commands explicitly listed below. Staff cannot modify their own access policy unless they independently have Manage Server permission.

Global owner operations are separate from server-level administration.

## Discord command access

### Member programming commands

Keep the source programming tools and add/retain these explicitly:
- `pypi`
- `stackoverflow`
- `charinfo`
- `snowflake`
- `ghrepo`
- `ghissue`
- `ghpr`

Also retain the source's Python documentation/PEP lookup, syntax checking, formatting, error explanation, snippets, project inspection, code review, documentation drafting, dependency inspection, regex validation, JSON/YAML formatting, quizzes, and isolated runner where permitted.

All code execution must use the separate sandbox runner with CPU, memory, process, output, time, and storage limits. Do not execute user code in the bot or dashboard process. Keep network access disabled in execution sandboxes by default.

### Staff-only community commands

All community commands are restricted to the server owner, server managers, or staff roles configured in the dashboard. This includes polls, suggestions, suggestion management, giveaways, AFK/reminders where designated by the final command matrix, self-roles configuration, subscription-role management, tags, and welcome-message configuration.

Member-facing self-service commands may be separately enabled by a server manager in the dashboard. They are not implicitly public.

### Staff moderation command

- `!mod @user` (and its slash equivalent, if retained) is available only to the server owner, members with Manage Server permission, and staff roles configured in that guild's dashboard.
- No ordinary member may invoke moderation actions or view staff moderation controls.
- Dashboard-only moderation configuration and access policy are enforced server-side, not merely hidden in the UI.

### Dashboard-only sections

- Auto-moderation: all settings, detection categories, policy mode, thresholds, exemptions, escalation, review, appeals, and emergency disable.
- Security / anti-nuke: all security modes, thresholds, trusted users/roles, policies, raid settings, logs configuration, and simulation controls.
- Moderation: staff permissions, role mapping, action policy, case settings, review policy, and moderation configuration.
- Setup: staff-role mapping, starboard configuration, welcome configuration, self-role allowlists, and other server setup.
- Runner configuration: dashboard only; remove Discord runner configuration commands.

The dashboard must default new guilds to Conservative AutoMod. Policy is per guild and cannot bleed across guild boundaries. All changes are audited.

## Removed Discord commands

Remove these commands from the Discord command registry and help output:
- `source`
- `branding`
- `invite`
- `raw`
- runner configuration group and all its subcommands
- Discord setup/configuration commands for AutoMod, security, moderation, staff permissions, starboard, and server setup

Do not remove internal diagnostics or source documentation from the repository; only remove the corresponding user-facing Discord commands.

## Auto-moderation engineering requirements

No implementation may claim zero blind spots or zero false positives. Use defense in depth:
1. Normalize events and preserve relevant context.
2. Apply trusted-role, exempt-channel, and policy exclusions.
3. Run independent detectors with bounded CPU and memory.
4. Correlate signals without treating repeated weak signals as proof.
5. Score confidence and severity separately.
6. Apply per-guild Conservative, Balanced, or Strict policy.
7. Prefer log/review for uncertain cases; require strong evidence for automatic destructive actions.
8. Verify Discord action success before reporting it.
9. Persist evidence references, decision reasons, actor, policy version, and outcome in the audit trail.
10. Support staff review, appeals, safe rollback where possible, and an emergency disable.
11. Test false positives, false negatives, evasion variants, rate limits, missing permissions, Discord API failures, retries, and duplicate events.

Permanent bans must never be triggered solely by low-confidence heuristic signals. All automated enforcement must have explicit per-guild controls and an auditable reason.

## Games

Add lightweight opt-in community games:
- trivia / quiz rounds;
- Wordle-style daily word puzzle;
- Tic-Tac-Toe;
- Connect Four;
- Hangman / word guessing.

Games are member-facing only if enabled by the server manager. They must be rate-limited, ephemeral or channel-configurable, and must not require a persistent high-memory process. Do not add gambling, paid-entry, or chance-based prize mechanics.

## Resource constraints

Prefer a small Go binary, bounded worker pools, bounded caches, pagination, database indexes, and lazy loading. Avoid unbounded goroutines, in-memory message history, expensive synchronous API calls, and heavyweight always-on services. Establish measured memory/CPU/storage budgets and benchmark before claiming low-RAM suitability.

## Migration and compatibility

Preserve existing useful command behavior and aliases where compatible, but do not preserve configuration commands that conflict with dashboard-only administration. Update help output, permissions, docs, tests, and slash-command registration together. Authorization must be enforced in the command handler and service layer, not just command visibility.
