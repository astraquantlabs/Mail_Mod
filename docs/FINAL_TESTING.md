# Staging Final-Test Checklist

This checklist is for a **disposable test server only**. Do not run destructive security tests in a production community. HONEY 🍯POT and anti-nuke can permanently ban test accounts.

## 1. Preconditions

- Create a throwaway Discord server and use dedicated test accounts.
- Enable Message Content Intent and Server Members Intent in the Developer Portal.
- Give the bot only the permissions required by the modules under test. For anti-nuke, grant View Audit Log.
- Keep the bot's highest role above test members it must moderate.
- Configure `.env` with `DISCORD_TOKEN`, `DISCORD_APPLICATION_ID`, and an appropriate `DATABASE_PATH`. Never commit `.env`.
- Run:

~~~sh
bun install
bun run migrate
bun run register-commands
bun run typecheck
bun test
bun run lint
bun run start
~~~

## 2. Command routing and permissions

- Run `!ping`, `/ping`, and `@Bot ping`.
- Run `!help`, `/help`, and a bare bot mention.
- Mention the bot in the middle of a sentence; it must not execute a command.
- Run an unknown bot-mention command; it must return the helpful unknown-command response.
- Use a non-admin account to run `!setup status` and `/security mode`; both must be denied with the configured unauthorized response.
- Verify staff can use moderation and modmail staff tools but cannot change setup or security settings.

## 3. Automod

- Enable automod and configure a harmless test blocked term.
- Verify the blocked term is detected in plain text, separator-obfuscated text, and Unicode-lookalike variants.
- Verify benign words that merely contain a blocked substring are not flagged.
- Test mention floods, caps, duplicate messages, burst messages, cross-channel duplicates, emoji floods, combining-mark/Zalgo text, invisible controls, suspicious links, and dangerous attachment extensions.
- Add a channel exemption and a role exemption; verify only the intended channel/role bypasses automod.
- Add and remove a user exemption; verify it takes effect immediately.
- Check that deletes, strikes, timeouts, and moderation logs accurately reflect the action actually completed.
- Test with automod disabled and verify no automod enforcement occurs.

## 4. Anti-nuke and anti-raid

- Start in balanced mode and ensure the test actor is not on the trusted-admin allowlist.
- In the disposable server, test channel/role creation bursts (balanced threshold: 7) and deletion bursts (balanced threshold: 4).
- Test strict mode separately (creation threshold: 5; deletion threshold: 3).
- Test webhook changes, bot additions, member kicks/bans, and dangerous role permission grants.
- Verify audit-log attribution, de-duplication, threshold alerts, and ban outcomes. Confirm that missing View Audit Log permission is reported as degraded protection.
- Test raid detection using only test accounts. Balanced mode alerts; strict mode can timeout recently created accounts during a burst.
- Verify a trusted administrator is not automatically punished.
- Confirm the bot does not claim to restore deleted channels or roles; restoration is not implemented.

## 5. HONEY 🍯POT

- Use a dedicated channel in the disposable server only.
- Verify the activation message shows the required HONEY 🍯POT title and warning.
- Post a message from a dedicated test account. Confirm the bot attempts deletion, permanent ban, logging, and staff notification.
- Verify staff and administrators are not exempt.
- Verify only explicitly allowlisted bots are exempt.
- Verify the server owner is not reported as bannable; Discord does not allow the bot to ban the owner.
- Never use a real member or production server for this test.

## 6. Modmail and moderation

- DM the bot to open a ticket; test single-server and multi-server selection.
- Reply from the private staff channel and confirm the user receives the reply.
- Test claim, priority, internal notes, close/reopen, block/unblock, search, snippets, transcript export, feedback, inactivity warning, and retention cleanup.
- Confirm modmail content is never passed to the translation provider.
- Test warn, timeout/untimeout, kick, ban/unban, purge, slowmode, lock/unlock, and case history using test accounts.
- Test role hierarchy and missing-permission failures; the bot must report failures rather than claiming success.

## 7. Programming, translation, games, and Snowball

- Test PyPI, Stack Overflow, GitHub repository/issue/PR, Unicode character, and Discord snowflake commands.
- Test translation buttons and each supported language. Confirm English remains the default and modmail is excluded.
- Test RPS, Tic-Tac-Toe, Connect Four, trivia, Hangman, Wordle, Minesweeper, and non-monetary Blackjack.\n- Use two test accounts to challenge/accept/decline Tic-Tac-Toe PvP; verify only the challenged account can accept, only the active player can move, and results appear in `!game leaderboard` / `/game leaderboard`.\n- Confirm expired sessions are cleaned up and remember active games are lost on restart.
- Test Snowball collection cooldown, capacity, throws, opt-out, upgrades, stats, and leaderboard. Do not treat unit tests as proof of concurrency/load safety.

## 8. Current implementation limits

The repository is **not yet production-certified**. The following requested capabilities remain incomplete and must not be marked as passed:

- A vetted 500+ multilingual blocked-term seed list. OpenAI text/image moderation and Google Safe Browsing URL reputation are now optional integrations; they require API keys and must be tested with provider credentials.
- Automatic restoration of deleted channels and roles.
- Button-driven PvP currently supports Tic-Tac-Toe only; Connect Four PvP and buttons for the single-player board games are not implemented. Game sessions remain memory-only and reset on restart. Persistent aggregate server results are implemented.
- Multi-process Snowball contention tests, live staging load tests, and economy balancing. CI includes a 1,000-operation single-process transaction stress test; it is not a multi-process concurrency certification.
- Live Discord end-to-end tests for permission and event behavior.

GitHub Actions currently verifies TypeScript typechecking, the automated unit suite, and Biome lint. Those checks do not replace this live staging checklist.
