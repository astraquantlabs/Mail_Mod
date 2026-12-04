# Programming Bot

A standalone, self-hosted Discord bot built with Bun, TypeScript, discord.js v14, and SQLite WAL. There is no web dashboard. Setup and security configuration are performed through admin-only Discord commands.

## Runtime and setup

### Requirements

- Bun 1.4.5 or newer (the bot runs directly on Bun; Node.js and npm are not required)
- A Discord application and bot token
- A persistent writable directory for the SQLite database

### Install from source

Run these commands from the repository root (the directory containing `package.json`):

~~~sh
bun install
cp .env.example .env
# Edit .env and set DISCORD_TOKEN and DISCORD_APPLICATION_ID
bun run migrate
bun run register-commands
bun run start
~~~

Database migrations also run automatically at bot startup. Run `bun run register-commands` again only when slash-command definitions change or when deploying the bot to a new application. Keep `.env` private and never commit it.

### Hosting panels (HeavenCloud / Pterodactyl-style)

Extract or clone the repository so that `package.json` and the `src/` directory are directly inside the server's working directory. Do not leave the project nested in an extra `Mail_Mod-main/` folder unless you configure that folder as the working directory.

- **Main file / entry point:** `src/index.ts`
- **Install command:** `bun install --production`
- **Startup command:** `bun run src/index.ts`
- **Working directory:** the repository root (often `/home/container`)

If the panel provides only a combined startup command, use the equivalent below, replacing `/home/container` if the panel uses a different root:

~~~sh
cd /home/container || exit 1
if [ -d .git ]; then git pull --ff-only || exit 1; fi
test -f package.json || { echo 'ERROR: package.json is missing from the project root'; exit 1; }
test -f src/index.ts || { echo 'ERROR: src/index.ts is missing'; exit 1; }
bun install --production || exit 1
exec bun run src/index.ts
~~~

Set `DISCORD_TOKEN` and `DISCORD_APPLICATION_ID` as panel environment variables (or provide a private `.env` in the project root). Preserve the `data/` directory and the configured SQLite database between restarts/redeployments. See [the deployment guide](docs/DEPLOYMENT.md) for troubleshooting.

- Bun 1.4.5+
- Node-compatible TypeScript ES modules via Bun
- discord.js v14
- SQLite through `bun:sqlite`
- Enable **Message Content Intent** and **Server Members Intent** in the Discord Developer Portal. Guild Moderation and Guild Webhooks gateway events are also used by security monitoring.
- Invite only with permissions required by the modules you enable. The bot needs View Audit Log for anti-nuke attribution and appropriate role hierarchy/permissions for moderation.

~~~sh
bun install
cp .env.example .env
# Set DISCORD_TOKEN and DISCORD_APPLICATION_ID in .env
bun run migrate
bun run register-commands
bun run start
~~~

Development: `bun run dev`. Checks: `bun run typecheck`, `bun test`, `bun run lint`.

## Command interfaces

The shared command registry supports slash commands, the configured prefix (default `!`), and bot-mention commands such as `@Programming Bot help`. Mention commands execute only when the bot mention starts the message. A bare mention displays help. The same command handlers and permission checks are used by each interface.

## Feature status

### Available baseline functionality

- **Moderation:** warn, timeout/untimeout, kick, ban, unban, purge, slowmode, channel lock/unlock, and member case history. Staff permissions and both moderator/bot role hierarchy are checked.
- **Automod:** Unicode NFKC and common Cyrillic/Greek lookalike normalization, zero-width removal, leetspeak normalization, separator and short-fragment evasion checks, configurable blocked terms with add/remove/list controls, invite protection, mention limits, caps detection, emoji floods, Zalgo/invisible-text checks, duplicate/burst/cross-channel spam detection, executable-file extension checks, scoped channel/role exemptions, and 24-hour strike escalation to guarded timeouts.
- **Anti-nuke/anti-raid:** audit-log monitoring for channel/role creation and deletion bursts, dangerous role permission grants, member role escalation, kicks, bans, bot additions, and webhook changes. Join-burst detection alerts in balanced mode and applies short verification timeouts to recent accounts in strict mode. Both use balanced/strict/off modes; anti-nuke includes a trusted-admin allowlist, event de-duplication, and threshold-based actor ban attempts.
- **Modmail:** DM ticket creation, multi-server selection, staff-channel replies, attachment URL forwarding, claim, per-ticket staff access controls, categories, internal notes, close/reopen, priority, block/unblock, ticket search, audit-channel logging, safe text/HTML transcript export, three-day inactivity warnings, four-day auto-close, post-close feedback ratings, and configurable closed-ticket retention pruning. Database constraints enforce one open ticket per user per server. Modmail content is not sent to the translation provider.
- **Programming:** PyPI package details, GitHub repository/issue/PR lookup, Stack Overflow search, Unicode character inspection, and Discord snowflake decoding. External JSON lookups use bounded caching, strict timeouts, response limits, and optional GitHub token authentication.
- **Games:** Rock-paper-scissors, Tic-Tac-Toe and Connect Four versus the bot, programming trivia, Hangman, Wordle-style word guessing, Minesweeper, non-monetary Blackjack, button-driven Tic-Tac-Toe PvP challenges, and persistent per-server aggregate results via `!game leaderboard` / `/game leaderboard`.
- **Snowball:** collection cooldown, inventory cap, shovel/pocket/warm-mitten/aim upgrades, throws, coins, accuracy, leaderboard, opt-out, and a 30-hit/20-miss/10-collect message catalogue.
- **HONEY 🍯POT:** explicitly configured channel; activation preflights bot permissions. Every human message and every non-allowlisted bot message triggers delete and permanent-ban attempts, followed by security logging and staff notification. Only explicitly allowlisted bots are exempt. Dynamic event logs do not expose message content to the translation provider.
- **Translation:** MyMemory integration for eligible bot embeds and HONEY 🍯POT notices. Languages: English, Spanish, Portuguese, Hindi, and Russian. English is the default; user preference is global. Modmail is excluded.

## Important limitations before production deployment

This repository is an actively developed baseline, not a fully hardened, production-certified moderation suite.

- Automod currently uses configurable blocked terms, Unicode/evasion normalization, behaviour heuristics, invite checks, and local URL-risk heuristics (lookalike domains, IP literals, URL credentials, punycode, and shorteners). Optional OpenAI moderation can review borderline text and up to three image attachments when `OPENAI_API_KEY` is configured. AI-only flags are review signals (not automatic deletion/timeout) to reduce false-positive harm. Optional Google Safe Browsing URL reputation checks up to five unique URLs per message when `GOOGLE_SAFE_BROWSING_API_KEY` is configured. Both integrations are disabled without their keys, have bounded timeouts, and fail open on provider errors. The bot sends message text/images to OpenAI and extracted URLs to Google when these integrations are enabled; disclose this in your server privacy notice. It still does **not** ship a vetted 500+ multilingual seed wordlist. Test custom rules in a staging server first.
- Anti-nuke can attribute and respond to monitored audit-log events, but it cannot restore deleted channels/roles or guarantee prevention. Without View Audit Log, protection is degraded. Trusted-admin configuration is critical to reduce false positives.
- Single-player game sessions and PvP challenges use bounded in-memory state and are lost on restart. Button-driven PvP currently supports Tic-Tac-Toe only; Connect Four versus the bot still uses text moves. Persistent aggregate game results are stored in SQLite, but per-game breakdowns and a live Discord UI test remain outstanding.
- Modmail currently supports ticket reopen/close, block/unblock, search, priority, claim, internal notes, attachment URL forwarding, text transcript export, inactivity warnings after three days, and automatic closure after four inactive days. Feedback collection is available as a 1–5 rating prompt after ticket closure. Closed-ticket retention pruning defaults to 90 days and can be configured by administrators from 30–365 days.
- Snowball data is persistent. The repository now has 1,000-operation single-process transaction stress tests for collection and throws; this is not a substitute for multi-process contention tests, live staging load, or economy balancing.
- MyMemory is a third-party service. Selected eligible embed text is sent to it; provider quotas and availability are outside this bot's control. Optional automod integrations may also send message text/images to OpenAI and URLs to Google Safe Browsing when configured.
- HONEY 🍯POT bans are intentionally strict and are not automatically reversible; authorized staff can still use the moderation unban command. Do not configure it in an ordinary channel. Discord cannot ban the guild owner; hierarchy and missing permissions can also block a ban.

## Configuration commands

- `/setup`: prefix, staff role, mod-log and modmail-log channels, automod toggle, custom blocked-term add/remove/list, status.
- `/security`: anti-nuke mode, trusted administrators, automod exemptions.
- `/honeypot`: set channel, manage explicit bot allowlist, status.
- `/modmail setup`: configure the private ticket category.

All setup/security commands are admin-only. Staff get public commands, moderation, and ticket tools; they do not get server security configuration.

## Database and privacy

SQLite uses WAL, foreign keys, numbered SQL migrations, and prepared statements. The database is stored at `DATABASE_PATH`. Back it up while the bot is stopped or use a SQLite-consistent backup procedure. User language preferences are global by Discord user ID. Modmail content is never passed to translation services.

## License

MIT. See [LICENSE](LICENSE).
