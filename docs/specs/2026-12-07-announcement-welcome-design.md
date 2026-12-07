# Announcement and Welcome Systems — Design Specification

**Date:** 2026-12-07  
**Repository:** `astraquantlabs/Mail_Mod`  
**Status:** Draft for user review — implementation not authorized yet

## 1. Goals

Add two configurable Discord embed workflows to Programming Bot:

1. An administrator-operated announcement builder that publishes either an **Announcement** or **Rules** embed.
2. An automatic member-join welcome embed with an administrator-operated editor.

Both systems must fit the existing Bun, TypeScript, discord.js v14 and `bun:sqlite` architecture. Preserve existing commands, guild settings, data and installation behavior. Do not add a web dashboard, Redis, PostgreSQL or a new runtime dependency.

## 2. Existing architecture and compatibility findings

The current repository already provides:

- A command registry in `src/core/build-registry.ts`.
- Shared command contracts in `src/core/command-types.ts`.
- Slash-command dispatch in `src/events/interaction-create.ts`.
- Prefix-command dispatch in `src/events/message-create.ts`.
- Guild settings in `src/database/repositories/guild-settings.ts`, stored in `guild_settings.config_json`.
- A `welcomeChannelId` setting already read and written by `src/commands/setup.ts`.
- Ordered SQL migrations in `src/database/migrate.ts`.
- Guild Members gateway intent enabled in `src/index.ts`.
- Global client mention parsing disabled through `allowedMentions: { parse: [], repliedUser: false }`.

Compatibility requirements:

- Reuse the existing `welcomeChannelId` key. Do not introduce a second welcome-channel setting.
- Add welcome configuration keys without replacing or discarding unrelated `config_json` values.
- If a migration is needed, make it additive and safe for existing installations. Prefer keeping the new settings in `config_json` unless implementation inspection demonstrates a concrete need for relational columns.
- Do not alter existing command names or behavior except where a narrowly scoped integration is necessary.
- Register new commands in the existing registry and slash-command registration flow.
- The current generic `admin` access guard also grants Manage Guild. The new workflows must independently enforce the user's stricter requirement: guild owner or a member with the Discord Administrator permission. Do not unintentionally change authorization for unrelated commands.

## 3. Announcement builder

### 3.1 Invocation and access

- One command name: `announce`.
- Support both slash and prefix invocation: `/announce` and `!announce`.
- Server-only.
- Only the guild owner or a member with Discord Administrator permission may open, operate or publish through the builder.
- Do not grant access merely for Manage Guild or a configured Staff role.
- Only the administrator who opened a builder session may operate its controls.

### 3.2 Builder workflow

Use a multi-step interactive Discord component workflow, with a preview and explicit publish confirmation:

1. Select mode: **Announcement** or **Rules**.
2. Select a destination text-based channel in the current guild.
3. Configure the embed title, optional subtitle and description.
4. Configure the image:
   - Default to the server icon.
   - Allow no image.
   - Allow a Discord image attachment.
   - Allow an HTTPS image URL.
5. Add zero or more link buttons. Each button has a label, URL and optional emoji.
6. Preview the resulting embed and buttons.
7. Publish only after explicit confirmation, or cancel.

No drafts are saved. Abandoned sessions expire and their components are disabled or otherwise made unusable. The builder must not publish twice from duplicate or stale component interactions.

### 3.3 Embed layout and Discord rendering

The published content is an embed, not a plain-text announcement.

Discord controls embed rendering. A wide image cannot be placed above the title as a true banner using a standard embed. Use the server icon or selected square image as the embed thumbnail and use the selected wide/custom image in Discord's native main-image position below the description. Do not simulate or promise unsupported top-banner positioning.

The mode selector may set mode-specific title defaults or accent styling, but both modes use the same fields and builder. Rules are published through `/announce`; do not add a separate `/rules` publishing command as part of this feature.

### 3.4 Content and limits

- Maximum description: **1,000 words**.
- Also enforce Discord embed limits, including the 4,096-character description limit and 6,000-character aggregate text limit across all embeds in the message.
- Enforce title, footer, field and component limits before preview/publish.
- One embed only. Do not split oversized content into multiple embeds or messages.
- Reject invalid content with a clear validation message; do not silently truncate user-authored announcement text.
- The embed should contain no more than one description. Subtitle can be represented as a concise field or incorporated into the embed title/description while preserving the selected visual hierarchy.

### 3.5 Link buttons and URLs

- Support multiple link buttons within Discord's component limits: at most 5 action rows and at most 5 buttons per row; use link-style buttons only, with a maximum of 25 buttons per message.
- Each button has a non-empty label, a valid HTTP(S) URL and an optional emoji.
- Validate URLs before preview and again before publication.
- Do not allow custom IDs or interaction actions on URL buttons.
- Invalid or unavailable custom emoji must produce a clear validation error or be removed only with the administrator's explicit correction; do not silently substitute an unrelated emoji.

### 3.6 Image validation

- Server icon is the default when available.
- Allow image removal.
- Allow an image attachment uploaded in Discord and an externally hosted HTTPS image URL.
- Verify attachment content type and size against Discord's current upload constraints; do not trust the filename or declared extension alone.
- Restrict remote URLs to HTTPS and validate that the target is an image using bounded, timeout-protected retrieval or a safe Discord-compatible URL strategy. Do not fetch arbitrary internal/private network destinations.
- If a remote URL cannot be safely validated, reject it with an actionable message.
- Preserve the selected image through preview and publication without creating persistent draft storage.

## 4. Welcome system

### 4.1 Invocation, access and trigger

- Automatically publish a welcome embed when a non-bot member joins a guild.
- Provide both `/welcome` and `!welcome` to open the same interactive configuration editor.
- The editor is server-only and restricted to the guild owner or a member with Discord Administrator permission.
- No web dashboard.
- The existing `/setup` welcome-channel setting remains compatible and continues to be the configured destination.
- If no welcome channel is configured, do not send a message; log at an appropriate non-noisy level.
- The listener must handle unavailable channels, missing permissions and send failures without crashing the bot.

### 4.2 Editor workflow

The editor configures:

- Welcome destination channel, reusing `welcomeChannelId`.
- Embed title.
- Optional subtitle.
- Description.
- Image choice: server icon by default, no image, uploaded image or HTTPS image URL.
- Preview before saving.
- Explicit save or cancel.

The welcome embed is sent automatically after a member joins. The editor's preview must not trigger a real welcome event or notify the server.

### 4.3 Word and embed limits

- Maximum welcome description: **500 words**.
- Also enforce Discord's 4,096-character description limit and 6,000-character aggregate embed text limit.
- Do not split the welcome message or silently truncate configured text.
- Reject invalid configuration before saving and explain which limit was exceeded.

### 4.4 Supported placeholders

Support exactly these placeholders in administrator-authored welcome title, subtitle and description:

| Placeholder | Replacement |
|---|---|
| `{member}` | Mention of the joining member |
| `{server}` | Guild name |
| `{member_count}` | Current guild member count |
| `{username}` | Joining member's username |
| `{created_at}` | Joining member's account creation date |

Requirements:

- Replace placeholders using safe, deterministic string substitution; do not evaluate arbitrary expressions or code.
- Escape or neutralize unintended user-controlled mentions.
- Permit only the intended joining member mention from `{member}`; configure message-level allowed mentions so `@everyone`, roles and arbitrary user mentions cannot ping.
- Define and test the date format and timezone used for `{created_at}`; use a stable readable format.
- Unknown placeholders should be surfaced during preview/validation rather than silently interpreted.

### 4.5 Persistence

- Persist welcome configuration per guild in the existing SQLite-backed guild settings.
- Preserve unrelated keys in `config_json` during every update.
- Existing `welcomeChannelId` must remain the canonical channel key.
- Configuration must survive process restarts.
- If no explicit welcome text has been saved, use a safe default welcome embed; do not require every existing server to reconfigure after upgrading.
- Image attachment persistence requires special care: Discord attachment URLs may expire or become inaccessible. For saved welcome images, store a validated durable HTTPS image URL or use an explicitly supported persistent asset strategy. Do not store an ephemeral interaction attachment URL and assume it will remain valid indefinitely. The implementation plan must specify and test the chosen behavior before coding.

## 5. Interactive component lifecycle

- Use Discord-native modals, select menus, buttons and message components as appropriate.
- Respect Discord modal and component limits. If the full configuration exceeds one modal's input limit, use a clear multi-step workflow.
- Restrict every component interaction to the initiating administrator and the originating guild.
- Validate all submitted values server-side; never rely on disabled controls or client-side checks as authorization.
- Acknowledge interactions within Discord's response window and handle expired/unknown sessions cleanly.
- Expire idle sessions, disable stale controls and avoid unbounded in-memory session growth.
- Ensure prefix and slash entry points converge on the same builder logic. The prefix path must account for the existing command context's lack of direct attachment fields; implementation must explicitly support Discord message attachments without breaking the shared command contract.

## 6. Permission and operational safeguards

- Enforce guild owner or Discord Administrator for builder access, every component action, save and publish.
- Verify bot permissions in the selected channel before publishing/sending, including View Channel, Send Messages and Embed Links. Check attachment permissions where relevant.
- Validate that the destination belongs to the current guild and is a supported text-based channel.
- Keep message mentions restricted. Only the intended welcome member mention is allowed.
- Catch and log errors with useful context while keeping tokens, credentials and private message content out of logs.
- Never claim a message was published or a setting saved until the Discord/SQLite operation succeeds.

## 7. Suggested implementation boundaries

Follow existing repository conventions, but keep the responsibilities small and testable. Expected logical boundaries:

- Announcement command and builder workflow.
- Announcement input validation and embed construction.
- Welcome command and editor workflow.
- Welcome configuration persistence through the existing guild settings repository.
- Welcome placeholder rendering.
- Guild member join listener.
- Shared component/session utilities only if they are genuinely reusable and do not overcomplicate the feature.

Do not create a web dashboard or add new runtime dependencies for this feature.

## 8. Test plan and acceptance criteria

### Announcement tests

- Mode selection and destination channel validation.
- Administrator-only authorization, including rejection of Manage Guild without Administrator.
- Title, subtitle and description validation.
- 1,000-word and Discord character/aggregate embed limits.
- Single-embed behavior and no splitting.
- Image default, removal, attachment validation and HTTPS URL validation.
- Link button URL, label, emoji and component-count validation.
- Preview, cancel, confirmation and duplicate/stale interaction handling.
- Prefix and slash invocation both reach the same builder.
- No draft data is persisted.

### Welcome tests

- Automatic member-join handling, including bot-member exclusion.
- Missing/unconfigured channel and inaccessible channel handling.
- Administrator-only editor access.
- 500-word and Discord embed limits.
- All five placeholders, unknown placeholders and mention safety.
- Default server icon, image removal and custom image handling.
- Preview does not send a real welcome message.
- Save persists settings; settings survive reopening/restart.
- Existing `welcomeChannelId` remains functional and unrelated config keys are preserved.
- Prefix and slash editor invocation both work.

### Regression and release checks

- Existing test suite passes.
- TypeScript typecheck passes.
- Biome lint passes.
- Existing command registration and setup panel remain functional.
- Database migration tests prove existing guild data/configuration is preserved.
- Manual Discord verification is required for actual modal, select-menu, attachment, embed and welcome-event behavior. Automated tests alone do not prove live Discord behavior.

## 9. Non-goals

- No web dashboard.
- No draft saving or announcement history.
- No automatic multi-embed splitting.
- No separate `/rules` command.
- No staff-role access for these builders.
- No new database server, Redis, sharding or runtime dependency.
- No promise of a top-of-embed wide banner; Discord's native embed layout is authoritative.

## 10. Review notes and unresolved implementation detail

Self-review identified one implementation decision that must be resolved in the implementation plan: how a custom welcome image uploaded during configuration is retained durably. Discord interaction attachment URLs must not be assumed permanent. The preferred low-dependency behavior is to persist a validated durable HTTPS image URL for long-lived welcome configuration, while still allowing uploaded images for one-off announcements. If uploaded welcome assets must persist, the implementation must use a durable storage mechanism already available to the bot host or explicitly request a host-provided persistent asset URL; it must not silently add a third-party storage dependency.

The current `/setup` panel already configures `welcomeChannelId`. The new editor should reuse and display that setting rather than create a conflicting second destination setting. The current permission helper's Manage Guild behavior is broader than the requirement for these two workflows, so their strict Administrator check must be explicit and tested without unintentionally changing other command authorization.
