# Programming Bot

[![CI](https://github.com/astraquantlabs/Mail_Mod/actions/workflows/ci.yml/badge.svg)](https://github.com/astraquantlabs/Mail_Mod/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![Runtime: Bun](https://img.shields.io/badge/runtime-Bun-black?logo=bun)](https://bun.sh/)
[![Language: TypeScript](https://img.shields.io/badge/language-TypeScript-3178C6?logo=typescript)](https://www.typescriptlang.org/)


An open-source, self-hosted Discord bot for programming communities, built with Bun, TypeScript, discord.js v14, and SQLite WAL. It brings moderation, configurable automod, security-event monitoring, modmail, programming utilities, and community games into one modular application. There is no web dashboard: setup and security configuration are managed through administrator-only Discord commands.

> Looking for the earlier Python edition? See [Programming Bot — Python (legacy)](https://github.com/astraquantlabs/Modmail-Python.bot). It is a separate codebase and is not a drop-in migration target.



> **Project status:** Community-maintained open-source project in active development. This is a self-hosted baseline, not a certified moderation or security product. Review the limitations and privacy notes before enabling punitive actions or third-party integrations.

## Project status

Programming Bot is an actively developed, self-hosted baseline. It is not presented as production-certified. Review the limitations, data flows, and permission requirements below, and test moderation policies in a staging server before enabling punitive actions.

**Current stack:** Bun, TypeScript, discord.js v14, and SQLite WAL. Setup and security configuration are handled through administrator-only Discord commands; there is no web dashboard.

## Quick start

1. Install [Bun](https://bun.sh/) 1.4.5 or newer.
2. Clone this repository and enter its directory.
3. Install dependencies and create your private environment file.
4. Add your Discord bot token and application ID.
5. Register slash commands and start the bot.

```sh
git clone https://github.com/astraquantlabs/Mail_Mod.git
cd Mail_Mod
bun install
cp .env.example .env
# Edit .env: set DISCORD_TOKEN and DISCORD_APPLICATION_ID
bun run register-commands
bun run start
```

Keep `.env` and the SQLite database private. Enable the required Discord gateway intents in the Developer Portal. See the deployment and privacy sections before inviting the bot to a production server.

## Runtime and setup

### Requirements

- Bun 1.4.5 or newer (the bot runs directly on Bun; Node.js and npm are not required)
- A Discord application and bot token
- A persistent writable directory for the SQLite database

### Install from source

Run these commands from the repository root (the directory containing `package.json`):

~~~sh
bash scripts/install.sh
cp .env.example .env
# Edit .env and set DISCORD_TOKEN and DISCORD_APPLICATION_ID
bun run register-commands
bun run start
~~~

Database migrations also run automatically at bot startup. Run `bun run register-commands` again only when slash-command definitions change or when deploying the bot to a new application. Keep `.env` private and never commit it.

### HeavenCloud (no custom startup command)

Create the server using the **Bun** runtime option, not Node.js or Python. The repository is a Bun + TypeScript application and uses Bun's built-in SQLite driver.

Use these panel values:

- **Runtime / server type:** Bun
- **Main File:** `src/index.ts` (13 characters; within HeavenCloud's 16-character limit)
- **Working directory:** the project root containing `package.json`

Keep HeavenCloud's generated Bun startup command unchanged. Do not select the Node.js image and do not use `ts-node`: Node.js + `ts-node` cannot load the project's `bun:sqlite` database driver. Set `DISCORD_TOKEN` and `DISCORD_APPLICATION_ID` in the panel's environment variables. The Bun server template must install the project's package dependencies before launching the main file; if the selected template exposes a dependency-install setting, leave its normal Bun install step enabled.

After the first start, confirm the console reports `Bot ready`. Slash-command definitions still need to be registered once for a new Discord application using the documented registration step below.

### Other hosting panels

Deploy the repository contents directly into the server working directory:

~~~text
server-root/
├── package.json
├── .env.example
├── src/
│   └── index.ts
└── data/
~~~

Do not leave the project nested inside `Mail_Mod-main/` unless the panel's working directory points to that nested folder. Do not upload only `src/`; `package.json` is required for the local dependencies.

- **Main file / entry point:** `src/index.ts`
- **Working directory:** the repository root (commonly `/home/container`)
- **Separate install step, when available:** `bash scripts/install.sh`
- **Startup script, only if editable:** `bash scripts/start.sh`

A host with a locked startup command is supported when its existing command already runs `bun install` before `bun run src/index.ts`, or when the panel provides a separate dependency-install/build step. For example, this fixed command works when the project root and current working directory are both `/home/container`:

~~~sh
if [[ -d .git ]] && [[ 1 == "1" ]]; then git pull; fi
if [ -f /home/container/package.json ]; then bun install; fi
bun run src/index.ts
~~~

The absolute `package.json` check does not change the current working directory. The host must start in the project root so that `bun install` installs dependencies beside the same `src/` directory. If the host runs only `bun run src/index.ts` and provides neither an install/build step nor automatic dependency installation, the repository cannot install missing packages before static imports load. Use a host with a dependency-install step or Docker support instead.

Set `DISCORD_TOKEN` and `DISCORD_APPLICATION_ID` as panel environment variables (or provide a private `.env` file). Preserve the `data/` directory and configured SQLite database between restarts/redeployments. See [the deployment guide](docs/DEPLOYMENT.md) for troubleshooting.

### Docker deployment

For hosts that support Docker but do not expose startup-command settings:

1. Copy `.env.example` to `.env` and set `DISCORD_TOKEN` and `DISCORD_APPLICATION_ID`.
2. Run `docker compose up -d --build` from the repository root.
3. Keep the Docker volume `bot-data` persistent; for direct panel deployments, preserve the `data/` directory.

Docker installs production dependencies during image build and starts the bot with the correct entry point. Do not commit `.env`.

- Enable **Message Content Intent** and **Server Members Intent** in the Discord Developer Portal. Guild Moderation and Guild Webhooks gateway events are also used by security monitoring.
- Invite only with permissions required by the modules you enable. The bot needs View Audit Log for anti-nuke attribution and appropriate role hierarchy/permissions for moderation.

Development: `bun run dev`. Checks: `bun run typecheck`, `bun test`, `bun run lint`.

## Command interfaces

The shared command registry supports slash commands, the configured prefix (default `!`), and bot-mention commands such as `@Programming Bot help`. Mention commands execute only when the bot mention starts the message. A bare mention displays help. The same command handlers and permission checks are used by each interface.

## Feature status

### Available baseline functionality

- **Moderation:** warn, timeout/untimeout, kick, ban, unban, purge, slowmode, channel lock/unlock, and member case history. Staff permissions and both moderator/bot role hierarchy are checked.
- **Automod:** Existing servers retain the legacy score/strike policy until filter mode is enabled. Filter mode provides fourteen independently switchable filters with per-filter punishment and heat settings, heat decay, escalation, user/role/channel/domain whitelist entries, setup and master-settings panels, blocked-term management, and dedicated logging. All filters default OFF. Image Moderation requires both `PREMIUM_GUILD_IDS` eligibility and `OPENAI_API_KEY`; local detectors cover Unicode/evasion normalization, invites, caps, mentions, emoji, Zalgo, spam similarity, attachments, character limits, and newline spam.
- **Anti-nuke/anti-raid:** audit-log monitoring for channel/role creation and deletion bursts, dangerous role permission grants, member role escalation, kicks, bans, bot additions, and webhook changes. Join-burst detection alerts in balanced mode and applies short verification timeouts to recent accounts in strict mode. Both use balanced/strict/off modes; anti-nuke includes a trusted-admin allowlist, event de-duplication, and threshold-based actor ban attempts.
- **Modmail:** DM ticket creation, multi-server selection, staff-channel replies, attachment URL forwarding, claim, per-ticket staff access controls, categories, internal notes, close/reopen, priority, block/unblock, ticket search, audit-channel logging, safe text/HTML transcript export, three-day inactivity warnings, four-day auto-close, post-close feedback ratings, and configurable closed-ticket retention pruning. Database constraints enforce one open ticket per user per server. Modmail content is not sent to the translation provider.
- **Programming:** PyPI package details, GitHub repository/issue/PR lookup, Stack Overflow search, Unicode character inspection, and Discord snowflake decoding. External JSON lookups use bounded caching, strict timeouts, response limits, and optional GitHub token authentication.
- **Games:** Rock-paper-scissors, Tic-Tac-Toe and Connect Four versus the bot, programming trivia, Hangman, Wordle-style word guessing, Minesweeper, non-monetary Blackjack, button-driven Tic-Tac-Toe PvP challenges, and persistent per-server aggregate results via `!game leaderboard` / `/game leaderboard`.
- **Snowball:** collection cooldown, inventory cap, shovel/pocket/warm-mitten/aim upgrades, throws, coins, accuracy, leaderboard, opt-out, and a 30-hit/20-miss/10-collect message catalogue.
- **HONEY 🍯POT:** explicitly configured channel; activation preflights bot permissions. Every human message and every non-allowlisted bot message triggers delete and permanent-ban attempts, followed by security logging and staff notification. Only explicitly allowlisted bots are exempt. Dynamic event logs do not expose message content to the translation provider.
- **Translation:** MyMemory integration for eligible bot embeds and HONEY 🍯POT notices. Languages: English, Spanish, Portuguese, Hindi, and Russian. English is the default; user preference is global. Modmail is excluded.

## Important limitations before production deployment

This repository is an actively developed baseline, not a fully hardened, production-certified moderation suite.

- Automod currently uses configurable blocked terms, Unicode/evasion normalization, behaviour heuristics, invite checks, and local URL-risk heuristics (lookalike domains, IP literals, URL credentials, punycode, and shorteners). Optional OpenAI moderation can review borderline text and up to three image attachments when `OPENAI_API_KEY` is configured. AI-only flags are review signals (not automatic deletion/timeout) to reduce false-positive harm. Optional Google Safe Browsing URL reputation checks up to five unique URLs per message when `GOOGLE_SAFE_BROWSING_API_KEY` is configured. Both integrations are disabled without their keys, have bounded timeouts, and fail open on provider errors. The bot sends message text/images to OpenAI and extracted URLs to Google when these integrations are enabled; disclose this in your server privacy notice. The filter-mode configuration should be tested in a staging server before enabling punitive actions. Image Moderation requires a configured premium guild ID and OpenAI key. Test custom rules in a staging server first.
- Anti-nuke can attribute and respond to monitored audit-log events, but it cannot restore deleted channels/roles or guarantee prevention. Without View Audit Log, protection is degraded. Trusted-admin configuration is critical to reduce false positives.
- Single-player game sessions and PvP challenges use bounded in-memory state and are lost on restart. Button-driven PvP currently supports Tic-Tac-Toe only; Connect Four versus the bot still uses text moves. Persistent aggregate game results are stored in SQLite, but per-game breakdowns and a live Discord UI test remain outstanding.
- Modmail currently supports ticket reopen/close, block/unblock, search, priority, claim, internal notes, attachment URL forwarding, text transcript export, inactivity warnings after three days, and automatic closure after four inactive days. Feedback collection is available as a 1–5 rating prompt after ticket closure. Closed-ticket retention pruning defaults to 90 days and can be configured by administrators from 30–365 days.
- Snowball data is persistent. The repository now has 1,000-operation single-process transaction stress tests for collection and throws; this is not a substitute for multi-process contention tests, live staging load, or economy balancing.
- MyMemory is a third-party service. Selected eligible embed text is sent to it; provider quotas and availability are outside this bot's control. Optional automod integrations may also send message text/images to OpenAI and URLs to Google Safe Browsing when configured.
- HONEY 🍯POT bans are intentionally strict and are not automatically reversible; authorized staff can still use the moderation unban command. Do not configure it in an ordinary channel. Discord cannot ban the guild owner; hierarchy and missing permissions can also block a ban.

## Configuration commands

- `/setup`: prefix, staff role, mod-log and modmail-log channels, automod toggle, custom blocked-term add/remove/list, status.
- `/automod`: administrator-only filter setup, disable, master settings, per-filter management, whitelist, logging, reset, and preserved legacy status/threshold/escalation commands. `/blword` manages custom blocked terms.
- `/announce`: administrator-only announcement embeds sent to a selected server text channel. Mentions are suppressed by default.
- `/security`: anti-nuke mode, trusted administrators, automod exemptions.
- `/honeypot`: set channel, manage explicit bot allowlist, status.
- `/modmail setup`: configure the private ticket category.

All setup/security commands are admin-only. Staff get public commands, moderation, and ticket tools; they do not get server security configuration.

## Database and privacy

SQLite uses WAL, foreign keys, numbered SQL migrations, and prepared statements. The database is stored at `DATABASE_PATH`. Back it up while the bot is stopped or use a SQLite-consistent backup procedure. User language preferences are global by Discord user ID. Modmail content is never passed to translation services.

## License

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
