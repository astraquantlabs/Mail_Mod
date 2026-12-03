# Programming Bot

A standalone, self-hosted Discord bot built with Bun, TypeScript, discord.js v14, and SQLite WAL. There is no web dashboard. Setup and security configuration are performed through admin-only Discord commands.

## Runtime and setup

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

- **Moderation:** warn, timeout, kick, ban, and member case history. Staff role and bot role hierarchy are checked.
- **Automod:** Unicode NFKC normalization, zero-width removal, common leetspeak normalization, separator and short-fragment evasion checks, configurable blocked terms, invite protection, mention limits, caps detection, duplicate/burst detection, and executable-file extension checks.
- **Anti-nuke:** audit-log monitoring for channel/role create/delete, dangerous role permission grants, member role escalation, kicks, bans, bot additions, and webhook changes. Balanced/strict/off modes, trusted-admin allowlist, event de-duplication, and threshold-based actor ban attempts.
- **Modmail:** DM ticket creation, multi-server selection, staff-channel replies, attachments forwarded as links, claim, internal notes, close, and text transcript display. Modmail content is not sent to the translation provider.
- **Programming:** PyPI package details, GitHub repository/issue/PR lookup, Stack Overflow search, Unicode character inspection, and Discord snowflake decoding.
- **Games:** Rock-paper-scissors, Tic-Tac-Toe, Connect Four, programming trivia, Hangman, Wordle-style word guessing, Minesweeper, and non-monetary Blackjack.
- **Snowball:** collection cooldown, inventory cap, shovel/pocket/warm-mitten/aim upgrades, throws, coins, accuracy, leaderboard, and opt-out.
- **HONEY 🍯POT:** explicitly configured channel; every human message and every non-allowlisted bot message triggers delete and permanent-ban attempts, followed by security logging and staff notification. Only explicitly allowlisted bots are exempt.
- **Translation:** MyMemory integration for eligible bot embeds and HONEY 🍯POT notices. Languages: English, Spanish, Portuguese, Hindi, and Russian. English is the default; user preference is global. Modmail is excluded.

## Important limitations before production deployment

This repository is an actively developed baseline, not a fully hardened, production-certified moderation suite.

- Automod currently uses configurable blocked terms and local heuristics. It does **not** ship a 500+ multilingual wordlist, AI moderation, image moderation, or external URL reputation integration. Test custom rules in a staging server first.
- Anti-nuke can attribute and respond to monitored audit-log events, but it cannot restore deleted channels/roles or guarantee prevention. Without View Audit Log, protection is degraded. Trusted-admin configuration is critical to reduce false positives.
- Games use bounded in-memory sessions. Active games are lost on restart; PvP challenges, interactive game buttons, and persistent game leaderboards are not implemented yet.
- Modmail currently forwards attachment URLs and displays text transcripts; ticket reopen/block workflows, inactivity automation, snippets, search, HTML transcript export, and retention pruning are not implemented yet.
- Snowball data is persistent, but its game economy still needs balancing and concurrency/staging load tests.
- MyMemory is a third-party service. Selected eligible embed text is sent to it; provider quotas and availability are outside this bot's control.
- HONEY 🍯POT permanent bans are intentionally strict and irreversible through the bot. Do not configure it in an ordinary channel. Discord cannot ban the guild owner; hierarchy and missing permissions can also block a ban.

## Configuration commands

- `/setup`: prefix, staff role, mod-log channel, automod toggle, custom blocked terms, status.
- `/security`: anti-nuke mode, trusted administrators, automod exemptions.
- `/honeypot`: set channel, manage explicit bot allowlist, status.
- `/modmail setup`: configure the private ticket category.

All setup/security commands are admin-only. Staff get public commands, moderation, and ticket tools; they do not get server security configuration.

## Database and privacy

SQLite uses WAL, foreign keys, numbered SQL migrations, and prepared statements. The database is stored at `DATABASE_PATH`. Back it up while the bot is stopped or use a SQLite-consistent backup procedure. User language preferences are global by Discord user ID. Modmail content is never passed to translation services.

## License

MIT. See [LICENSE](LICENSE).
