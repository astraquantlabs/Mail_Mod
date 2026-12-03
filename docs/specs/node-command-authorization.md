# Node command authorization contract

## Access levels

Every Discord command must declare exactly one access level in its registry definition:

- \`member\`: any verified member of an approved, installed guild.
- \`staff\`: guild owner, a member with Discord Manage Server permission, or a member holding a dashboard-configured staff role for that guild.
- \`manager\`: guild owner or a member with Discord Manage Server permission. Configured staff roles do not grant this level.
- \`dashboard_only\`: not a Discord command. The authorizer rejects it and the Discord command registry refuses to register it.

Unknown or missing access metadata is denied. No separate manager or global-owner command tier exists. No global owner bypass is used for server commands.

## Guild policy source

The bot reads the authoritative \`public.bot_guilds\` installation registry and \`public.guild_settings.settings\` through its private PostgreSQL pool. A guild must have both \`approved = true\` and \`installed = true\`.

The dashboard-managed role mapping is stored in the existing JSONB settings object:

\`\`\`json
{
  "staff_role_ids": ["12345678901234567"]
}
\`\`\`

Role IDs must be Discord snowflakes. Malformed settings or database errors deny command execution. The policy is read on each command authorization so staff-role changes take effect without an in-memory stale cache.

No SQL migration is introduced by this module. The dashboard writer and audit event are implemented in later modules.

## Principal verification

Prefix and slash dispatch pass the gateway-provided guild, member, user ID and guild ID to the same authorizer. The authorizer verifies:
- guild and user IDs are valid Discord snowflakes;
- the guild object matches the supplied guild ID;
- the guild is approved and installed;
- the resolved member belongs to the expected guild and user;
- role checks use that member's Discord role cache;
- Manage Server checks use discord.js permission flags.

The service fails closed if storage, member resolution, or policy validation fails. Dashboard-only settings are never exposed as Discord command handlers.

## Boundaries

This module enforces command invocation access. It does not yet implement Discord OAuth dashboard sessions, browser route authorization, staff-role editing UI, moderation service authorization, or database RLS integration tests. Those remain separate release gates.
