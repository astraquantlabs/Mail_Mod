# Command UI and Help Redesign — Design Specification

**Project:** Programming Bot  
**Repository:** `astraquantlabs/Mail_Mod`  
**Baseline:** `main` at `6e3b67a923e1d0b5250da08ba69d4f6ec54ee595`  
**Status:** Approved design; awaiting user review before implementation

## 1. Goal

Replace the bot's plain, inconsistent command presentation with a cohesive, polished Discord embed experience across the help system and every command family, while preserving command behavior, access control, storage, and existing configuration.

## 2. Current repository findings

- `src/commands/help.ts` renders command entries as plain text lines inside embeds and has a category select menu.
- `src/embeds.ts` centralizes four basic embed helpers and a generic response embed, but does not yet provide reusable command-result layouts.
- `src/core/command-types.ts` exposes both `reply(string)` and `replyEmbed(...)`; commands can therefore bypass the embed system.
- `src/core/command-dispatcher.ts` sends unknown-command, permission, and cooldown messages as plain text.
- Commands are split across `src/commands/*.ts`; event adapters live in `src/events/message-create.ts` and `src/events/interaction-create.ts`.
- The repository uses Bun tests in `tests/*.test.ts`, plus `bun run typecheck` and `bun run lint`.

These findings are based on the inspected `main` branch at the baseline commit above. Re-check the branch before implementation to avoid overwriting newer work.

## 3. Approved user-facing design

### 3.1 Help landing page

- Use a clear branded title such as **PROGRAMMING BOT — COMMAND CENTER**.
- Include a short description, concise server/bot rules, and a clear instruction to select a category.
- Present command categories with consistent emoji/icon markers and short descriptions.
- Keep the interactive category selector; update the same help message when a category is selected.
- Keep the selector restricted to the user who invoked `/help`; disable it when its collector expires.
- Preserve the existing category set and command visibility rules. Do not expose staff/admin-only commands to users who cannot access them.

### 3.2 Category command pages

- Show each command as a compact, readable entry with command name, short description, and usage where available.
- Avoid dumping long unstructured text.
- Respect Discord embed field, description, and message limits. Split large category results into multiple embeds in the same message, never exceed Discord's ten-embed message limit.
- Keep the current category selector available while browsing.

### 3.3 Individual command detail

For `/help <command>`, show:
- Command name and short purpose.
- Usage / syntax.
- Aliases, if any.
- Category.
- Required permissions.
- Relevant examples only when the command's actual syntax is known.

Unknown commands receive a styled error embed. The help system must not invent aliases, permissions, or usage.

### 3.4 Consistent presentation for every command family

Create reusable embed presentation helpers in `src/embeds.ts` (or a small adjacent presentation module if implementation proves that separation cleaner). Apply them across Basic, Programming, Moderation, Security/AntiRaid, Modmail, Games, Snowball, Setup, and other registered commands.

- Success responses use the success style.
- Failures and invalid input use the error style.
- Risk notices and non-fatal restrictions use the warning style.
- Information, lookup results, status, and help use the information style.
- Use concise titles, structured fields, timestamps, and the existing Programming Bot footer.
- Use consistent visual language and restrained emoji/icon use; do not decorate every line.
- Preserve important result data, links, moderation case details, and actionable next steps.
- Use ephemeral responses for private interaction feedback where appropriate and supported by the existing command flow.

The dispatcher’s unknown-command, permission-denied, and cooldown responses must use the same embed system.

## 4. Architecture and boundaries

- `src/embeds.ts`: centralized color palette, footer/timestamp base, and typed helpers for success, error, warning, information, command result, and structured fields.
- `src/commands/help.ts`: help landing page, category pages, command detail pages, and component collector authorization/expiry.
- `src/core/command-types.ts`: retain compatibility during migration; do not remove `reply` until all callers have been migrated and verified.
- `src/core/command-dispatcher.ts`: route dispatcher-level failures through embed replies.
- `src/commands/*.ts`: migrate each command's user-facing output to reusable embed helpers without changing its underlying business logic.
- `tests/*.test.ts`: focused tests for embed construction, help visibility/formatting, and command response contracts.

Avoid a broad rewrite of command execution, permission policy, persistence, or interaction routing. Keep changes limited to presentation unless a small interface adjustment is necessary to support consistent embeds.

## 5. Behavioral and safety constraints

- Preserve all existing command names, aliases, prefix behavior, slash behavior, cooldowns, permissions, and command side effects.
- Preserve existing database schema and stored data; this redesign should not require a migration.
- Never expose hidden commands in help results.
- Never trust component interactions from users other than the help-menu owner.
- Handle expired/unknown component interactions without crashing or leaving unusable controls.
- Truncate or split user-controlled output safely; prevent malformed embed payloads and Discord API length errors.
- Escape or safely format user-supplied text where needed; do not allow user text to create misleading mentions.
- Do not leak private modmail content, staff-only data, tokens, or internal errors into public embeds.
- Do not claim that all bot responses are embeds until all command and dispatcher output paths have been audited and migrated.

## 6. Verification requirements

- Add focused tests before changing behavior and observe them fail for the intended reason.
- Test help category visibility for public, staff, and admin contexts.
- Test command detail for known, unknown, and inaccessible commands.
- Test long category lists and embed splitting at Discord limits.
- Test component ownership and collector expiry behavior where the current test seams allow deterministic coverage.
- Test representative success, warning, and error response builders.
- Run `bun test`, `bun run typecheck`, and `bun run lint`.
- Inspect the final diff for accidental business-logic changes and verify the current GitHub Actions result before declaring the work complete.
- Live Discord appearance and interaction behavior must still be checked in the user's test server; automated tests cannot prove visual rendering in Discord.

## 7. Delivery sequence

1. Establish shared embed presentation primitives and tests.
2. Redesign the help landing page, category pages, and individual command detail.
3. Migrate dispatcher-level and command-level user responses family by family, with focused tests.
4. Run full verification and review the complete diff for behavior, permissions, privacy, and visual consistency.

## 8. Out of scope

- Adding new commands or changing command functionality.
- Changing permissions or making staff/admin commands public.
- Reworking the database, migrations, hosting startup command, or environment variables.
- Adding a web dashboard or external UI service.
