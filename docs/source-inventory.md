# Python Source Archive Inventory

**Source archive:** `Modmail-Python.bot-main (2).zip`  
**Inspection date:** 2026-12-01  
**Destination:** private repository `astraquantlabs/Program_bot-`  
**Port target:** Node.js + strict TypeScript, discord.js, Fastify, Supabase PostgreSQL, lightweight dashboard

## Archive facts

- 180 ZIP entries; approximately 691 KB uncompressed.
- 28 functional Python cog modules under `bot/cogs/`, plus the package initializer.
- 35 Python test modules under `tests/`.
- A separate `runner/` service with API, sandbox engine, language adapters and Docker images for Python, JavaScript, C, C++ and Java.
- Existing persistence implementations: JSON store and SQLite store.
- Existing docs cover features, setup, operations, security, testing, advanced programming, and runner deployment.

## Feature inventory

1. **Programming tools:** Python syntax checking, optional formatting, common error explanations, curated snippets, PyPI/PEP/Python documentation/Stack Overflow lookup, character information, Discord snowflake information, Zen of Python.
2. **Advanced programming:** ZIP/project inspection, Python AST-based static review, README/API draft generation, dependency manifest inspection, bounded regex validation, JSON formatting, safe YAML formatting, quizzes, read-only GitHub repository/issue/PR lookup.
3. **Code execution:** separate authenticated runner; Python, JavaScript, C, C++, Java; bounded execution in disposable network-disabled containers. Bot does not execute submitted source locally.
4. **Community:** polls, suggestions, self-roles, AFK, reminders, tags, welcome messages, giveaways, subscriptions, starboard.
5. **Moderation:** moderation panel/actions, cases, moderation analytics, staff role permissions, Modmail threads/replies/transcripts/blocking.
6. **Safety/security:** automod, anti-nuke audit-log correlation, raid guard, security policy and event history, message/member logging.
7. **Information/operations:** help, ping, stats, source, branding, invite, rules, server/member/user information, raw message inspection, owner health and lifecycle commands.

## Cog and command decorator inventory

Static AST inspection found 117 command/group decorator sites. This count includes parent groups and nested groups, so it is not a count of 117 independent leaf commands. The current Git tree contains 28 functional cog files; the earlier archive summary's 29-module count included the package initializer.

| Cog | Decorated command/group sites |
|---|---:|
| afk | 1 |
| automod | 8 |
| code_runner | 8 |
| community | 5 |
| giveaway | 4 |
| help | 1 |
| info | 10 |
| moderation | 1 |
| moderation_intelligence | 1 |
| modmail | 6 |
| owner | 6 |
| programming_advanced | 12 |
| programming_tools | 5 |
| python_tools | 7 |
| raidguard | 1 |
| reminders | 3 |
| security | 20 |
| selfroles | 5 |
| setup_panel | 1 |
| staff_permissions | 5 |
| starboard | 3 |
| subscribe | 1 |
| tags | 2 |
| welcome | 1 |

Additional cog modules contain listeners/services rather than top-level command decorators, including anti-nuke, message logging, housekeeping, and error handling.

## Existing help and configuration behavior

- `bot/cogs/help.py` dynamically builds five pages: three public/member pages, one staff page, and one owner page.
- The current setup panel exposes the `$setup` command from `bot/cogs/setup_panel.py`.
- Configuration commands are distributed across multiple cogs, not only the setup panel. Examples include `automod` settings, `runner` settings, `suggestions` inbox settings, `security` policy settings, `selfroles` allowlist settings, `staffperm`, `starboard`, and `welcomemsg`.
- The port must classify each command by behavior. Configuration mutations move to the dashboard; member/staff operational actions remain commands unless they are genuinely setup/configuration operations. Read-only status and history commands are not automatically removed.
- Preserve command names, aliases, argument semantics, permission checks, response behavior and embed presentation for retained commands.
- Owner lifecycle commands must be reviewed individually; do not silently delete them as part of removing setup commands.

## Existing test coverage

The archive has 35 Python test files covering moderation, automod, anti-nuke, security policy/enforcement/audit, raid guard, code runner, programming tools, storage, setup/provisioning, staff permissions, help pages, sharding and reliability.

A baseline `python -m pytest -q` attempt in the inspection environment could not collect the suite because `discord.py` is not installed (`ModuleNotFoundError: No module named 'discord'`). This is an environment/dependency blocker, not evidence that the source tests pass or fail. The Go port will establish its own tests and port behavior-level regression cases from the source tests.

## Porting constraints

- This archive is the source of truth for feature behavior; README summaries alone are insufficient.
- Do not copy Python runtime dependencies into the Go bot.
- Use Node.js + TypeScript for the bot, dashboard server, API, and OAuth/install flow. Keep code execution in a separately operated isolated runner; do not port runner execution into the bot process.
- Keep submitted-code execution isolated from the bot/dashboard process. Preserve network-disabled execution and hard resource ceilings.
- Use Supabase PostgreSQL with schema migrations, row-level security, and guild-scoped records.
- No deployment is authorized.
- The public Python repository must remain untouched.


## Approved command and access changes (2026-12-02)

See [command access and feature policy](specs/2026-12-02-command-access-and-feature-policy.md).

- Keep `pypi`, `stackoverflow`, `charinfo`, `snowflake`, `ghrepo`, `ghissue`, and `ghpr` as member programming tools. These seven commands already exist in the inspected Python source; the Go port must preserve them.
- Remove the Discord commands `source`, `branding`, `invite`, and `raw`.
- Remove Discord runner configuration commands. Runner policy is configured in the dashboard.
- Auto-moderation, security/anti-nuke, moderation configuration, setup, staff permissions, starboard, and other server configuration are dashboard-only.
- The `!mod @user` operational command is limited to the guild owner, Manage Server members, and dashboard-configured staff roles.
- Community commands are staff-only by default. A server manager may explicitly enable safe member-facing self-service features in the dashboard.
- Add opt-in lightweight games: trivia, Wordle-style puzzles, Tic-Tac-Toe, Connect Four, and word guessing.
- Never claim zero false positives or zero blind spots. AutoMod uses layered independent detection, confidence/severity separation, conservative review, auditability, and controlled recovery.
