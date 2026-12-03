# Architecture

## Runtime constraints
Single Bun process, discord.js v14, SQLite WAL. Target a 356 MB memory ceiling. Keep caches, rate-limit buckets, game sessions, and event queues bounded. No dashboard, Redis, PostgreSQL, or sharding.

## Core flow
Discord gateway events enter event adapters. Prefix, mention, and slash input resolve through one command registry and dispatcher. The dispatcher enforces cooldowns and permissions before invoking handlers. Component callbacks must repeat authorization checks; hidden buttons are not an access-control boundary.

## Access levels
- Public: ordinary members.
- Staff: configured staff role plus server owner/administrators; public commands and moderation tools only.
- Admin: server owner, Administrator, or Manage Server; setup and security configuration.

## Storage
SQLite WAL with numbered migrations, prepared statements, foreign keys, and repository boundaries. Guild settings are isolated by guild ID. User language preference is global by Discord user ID. Modmail data is never passed to translation services.

## Security boundaries
- Never fetch arbitrary user-provided URLs. Reputation checks must reject private, loopback, link-local, and non-HTTP(S) destinations.
- External APIs have strict timeouts, bounded response sizes, rate limits, and bounded caches.
- Automod uses multiple signals and confidence thresholds; uncertain content is logged/reviewed rather than automatically punished.
- Anti-nuke correlates events with audit-log attribution and deduplicates audit entries. Missing audit-log access means degraded protection, not a claim of safety.
- HONEY 🍯POT is opt-in and channel-ID scoped; it must never default to an ordinary channel.
- Discord cannot ban the guild owner. Role hierarchy and missing permissions can block enforcement; report actual API outcomes.

## Translation privacy
Only eligible bot embeds and HONEY 🍯POT messages expose translation controls. Modmail is categorically excluded. MyMemory receives selected text; never send private modmail, secrets, credentials, or content beyond configured limits. Anonymous usage is subject to provider quotas.
