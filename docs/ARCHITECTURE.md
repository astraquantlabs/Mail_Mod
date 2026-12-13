# Architecture

## Runtime constraints
One Bun process, discord.js v14, SQLite WAL. Keep memory bounded. There is no dashboard, Redis, PostgreSQL, or sharding. Game sessions, PvP challenge state, and recent-message state are in memory and reset on restart. Aggregate game results and Snowball inventories are stored in SQLite.

## Command flow
Message and interaction adapters parse input into a shared command registry. A central dispatcher applies cooldown and permission checks before handlers run. Component interactions must repeat authorization; hidden buttons are not an access-control boundary. PvP Tic-Tac-Toe buttons validate the challenged member and current player on every interaction.

## Access levels
- Public: any member.
- Staff: configured staff role, server owner, Administrator, or Manage Server.
- Admin: server owner, Administrator, or Manage Server.
All configuration/security commands use admin access.

## Storage
SQLite WAL, numbered migrations, prepared statements, foreign keys, and repository boundaries. Guild settings and moderation records are isolated by guild ID. Language preference is global by Discord user ID. Modmail messages are excluded from translation.

## Security boundaries
- Never fetch arbitrary user URLs. Any future reputation integration must reject private, loopback, link-local, and non-HTTP(S) destinations.
- External APIs require timeouts and bounded response sizes. Translation has bounded caches and usage quotas.
- Automod has a legacy score/strike path and an opt-in filter mode. Filter mode reads the guild filter snapshot from `config_json`, supports fourteen independently enabled filters, per-filter punishment/heat, bounded in-memory heat decay and offense escalation, user/role/channel/domain whitelisting, normalized blocked terms, and configured automod logging. All filters default OFF. Punishments are guarded by bot permissions and role hierarchy. Image Moderation is available only when the guild is listed in `PREMIUM_GUILD_IDS` and `OPENAI_API_KEY` is configured; provider errors fail open. The legacy score/strike path remains active when filter mode has not been activated.
- Anti-nuke correlates channel/role creation and deletion, member, role-permission, bot-addition, and webhook events with recent audit-log attribution, de-duplicates audit entries, and uses allowlisted administrators, separate event-family counters, and balanced/strict thresholds. It does not restore deleted channels or roles. Anti-raid detects rolling join bursts; balanced mode alerts, while strict mode applies a short timeout to new accounts during an active burst. Missing View Audit Log access means degraded anti-nuke protection.
- HONEY 🍯POT is opt-in and channel-ID scoped. Only explicitly allowlisted bots are exempt; staff/admin humans are not exempt. Permanent-ban failures must be reported truthfully.
- Discord cannot ban the guild owner. Role hierarchy and missing permissions can block enforcement.
- Modmail is private, server-scoped, and never translated. Attachments are forwarded as links, not downloaded and re-uploaded.

## Translation privacy
Translation controls are limited to eligible bot embeds and HONEY 🍯POT notices; modmail is categorically excluded. MyMemory receives selected text. Never send secrets, credentials, private modmail, or data beyond configured limits.


## Optional external moderation providers

OpenAI moderation and Google Safe Browsing are optional, environment-keyed adapters. They use short request timeouts and bounded input counts; failures are logged and local moderation continues without provider-derived findings. OpenAI receives message text and up to three image attachment URLs when enabled. Google receives up to five unique extracted URLs. Operators must disclose these external data transfers in their server privacy notices and assess provider terms before enabling the integrations.
