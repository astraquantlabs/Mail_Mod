# Programming Bot

A modular, self-hosted Discord bot for programming communities. Built with Bun, TypeScript, discord.js v14, and SQLite. It has no web dashboard; server configuration is performed through permission-checked Discord commands and Discord components.

## Runtime
- Bun 1.4.5 or newer
- Discord.js 14.28.x
- SQLite via Bun's built-in bun:sqlite
- Message Content Intent and Server Members Intent enabled in the Discord Developer Portal

## Quick start
1. Create a Discord application and bot in the Discord Developer Portal.
2. Enable Message Content Intent and Server Members Intent.
3. Invite the bot with only the permissions required by enabled features.
4. Install Bun and run:

~~~sh
bun install
cp .env.example .env
~~~

5. Set DISCORD_TOKEN and DISCORD_APPLICATION_ID in .env.
6. Register slash commands and start:

~~~sh
bun run register-commands
bun run start
~~~

Use bun run dev for development. Run bun test, bun run typecheck, and bun run lint for checks.

## Command interfaces
Every supported command uses one shared registry and dispatcher: prefix commands (default !, configurable per server), slash commands (/), and mention commands (for example, @Programming Bot help). Mention commands run only when the bot mention begins the message. A mention in the middle of a sentence never executes. A bare mention displays help.

## Planned feature set
Layered automod with false-positive protection, moderation cases, anti-nuke and raid protection, modmail, programming lookups, community utilities, games, HONEY 🍯POT, translation controls, and Snowball.

HONEY 🍯POT is explicitly configured and channel-ID scoped. A human message triggers delete, permanent-ban attempt, security log, and staff notification. Only explicitly allowlisted bots are exempt. Discord server owners cannot be banned by the bot; hierarchy and missing permissions can also block enforcement, and failures must be reported truthfully.

Translation uses MyMemory's anonymous free endpoint with strict rate limits, bounded caching, short timeouts, and graceful fallback. Languages: English, Spanish, Portuguese, Hindi, Russian. English is default; preferences are global per user. Translation controls are excluded from all modmail messages.

## Security and configuration
All setup and security settings are admin-only. Staff receive public commands and authorized moderation tools, not server configuration. No secrets are hardcoded. See docs/ARCHITECTURE.md.

## License
MIT. See LICENSE.
