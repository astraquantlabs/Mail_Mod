# Release checklist

This checklist is a release gate, not a claim that the project is production-certified. Run it against a disposable staging Discord server and a copy of test data. Never test destructive moderation or security actions against a real community.

## 1. Source and build

- [ ] Review the diff and confirm no secrets, tokens, database files, logs, or private transcripts are present.
- [ ] Confirm the intended version and update the changelog.
- [ ] Run `bun install --frozen-lockfile` (when supported by the lockfile and current Bun version).
- [ ] Run `bun run typecheck`.
- [ ] Run `bun test`.
- [ ] Run `bun run lint`.
- [ ] Build the Docker image if deployment files or runtime dependencies changed.
- [ ] Review dependency and workflow changes for unnecessary permissions or unpinned actions.

## 2. Configuration and persistence

- [ ] Start from a fresh test database and verify migrations.
- [ ] Upgrade a copy of the previous schema and verify existing configuration and records remain readable.
- [ ] Verify the configured database path is persistent and writable.
- [ ] Verify backup and restore procedures using a disposable database.
- [ ] Confirm secrets are supplied through environment variables or the host secret store.

## 3. Discord staging checks

- [ ] Confirm slash commands are registered and visible.
- [ ] Verify slash, prefix, and mention command paths use the same authorization rules.
- [ ] Verify public, staff, and administrator-only command access.
- [ ] Verify the bot role is below roles it must manage and above roles it must not manage.
- [ ] Verify missing gateway intents and missing Discord permissions produce actionable errors.
- [ ] Exercise moderation commands only against test accounts and disposable channels.
- [ ] Test automod with benign phrases, evasion variants, allowlists, exemptions, and provider timeouts.
- [ ] Test modmail create, reply, claim, close, reopen, transcript export, retention, and privacy boundaries.
- [ ] Test security monitoring with synthetic events where possible; verify audit-log attribution and false-positive safeguards.
- [ ] Verify games and button interactions, including restart behavior for in-memory sessions.
- [ ] Verify third-party integrations are disabled when their keys are absent and fail safely when providers time out.

## 4. Privacy and operations

- [ ] Review README disclosures for data sent to third-party providers.
- [ ] Confirm logs do not include tokens, message bodies, transcripts, or unnecessary personal data.
- [ ] Confirm opt-outs and retention settings behave as documented.
- [ ] Confirm restart behavior and persistent state are understood by operators.
- [ ] Record known limitations; do not describe unverified behavior as production-ready.

## 5. Publish

- [ ] Review the final diff and CI result.
- [ ] Create a Git tag and GitHub release with concise user-facing notes.
- [ ] Include upgrade and migration notes when relevant.
- [ ] Link the release from the README only after it exists.
- [ ] Monitor issues and CI after release.

## Rollback

Keep a verified backup before deploying schema changes. If a release fails, stop the bot, preserve logs needed for diagnosis after redaction, restore the last known-good application version, and restore data only from a verified backup. Do not run ad-hoc destructive SQL against production data.
