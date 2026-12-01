# Programming Bot — Private Hosted Edition

This repository contains the private, owner-operated edition of Programming Bot. It is separate from the public MIT-licensed self-hosted project.

## Product boundaries

- The public repository remains independently self-hostable by other communities.
- This private repository contains the centrally operated bot, owner-only control plane, and universal multi-server dashboard.
- Do not deploy this project unless the owner explicitly authorizes deployment.
- Do not publish private credentials, tokens, OAuth secrets, database URLs, or production configuration.

## Required product behavior

### Centralized bot and guild access
- One centrally operated Discord bot, owned and controlled by the repository owner.
- Guild installation is approval-only; no public install link.
- The owner can approve or deny applications from the private application channel.
- Each approved guild has isolated configuration and data boundaries.
- On an unauthorized guild join, the bot must reject access and leave promptly. Discord may permit a brief join event before the bot can enforce this.

### Application command
The owner-server-only command format is:

```text
!invite_request [server link] [server members] [server id]
```

A request posts applicant username, submitted member count, invite link, and guild ID to the configured private application channel, with Accept and Deny controls. The configured official owner guild ID—not a value supplied by the applicant—must guard command access. The owner user ID must authorize decisions. Submitted invite/member data is untrusted and must be validated; member counts should be checked against Discord after authorization where possible. Approval records are single-use, expire, and are audited.

Known private application channel ID: `1574044677399912468`.

The official owner guild ID and owner Discord user ID are deployment configuration values and must be supplied privately through environment variables. Never hardcode secrets or infer these IDs.

### Dashboard
- One universal dashboard for the owner to manage all approved guilds.
- Separate settings, policies, and configuration for every guild.
- Dashboard replaces setup/configuration commands; do not expose setup commands as the configuration path.
- Multi-page dashboard with more than five pages.
- Keep member-facing commands and staff-facing commands in separate help/dashboard sections, with balanced command counts per section.
- Owner-only central controls and audit visibility.

### Bot capabilities to preserve and improve
Start from the complete public Programming Bot source and preserve its existing modmail, moderation, automod, anti-nuke, raid protection, staff permissions, programming tools, community utilities, storage, and tests. Review each existing setup/configuration command and migrate its behavior into the dashboard before removing it. Do not silently drop features.

## Architecture and quality requirements
- Central API/control plane with authenticated Discord OAuth and owner authorization.
- Bot-to-control-plane communication must use authenticated outbound connections; do not require inbound ports on the bot host.
- Persistent database-backed guild registry, per-guild configuration, approval state, audit events, and revocation.
- Strict tenant isolation: every guild-scoped read/write is authorized against the selected guild and the owner's control-plane permissions.
- Secrets only in environment variables/secret manager; provide a safe `.env.example`.
- Automated tests for authorization, approval lifecycle, guild isolation, unauthorized guild joins, and existing bot regressions.
- Document local development, testing, and operational requirements.

## Current status
- Repository created as a private, empty repository; implementation is to be built here.
- No deployment has been authorized.
- This document is a requirements baseline, not a claim that features are implemented.
