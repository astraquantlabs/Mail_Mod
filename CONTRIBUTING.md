# Contributing

Thank you for considering a contribution to Programming Bot.

## Before you start

- Read the main [README](README.md), especially **Important limitations before production deployment** and **Database and privacy**.
- For security vulnerabilities, do not open a public issue. Follow [SECURITY.md](SECURITY.md).
- For large changes, open an issue first so scope and compatibility can be discussed.
- Preserve existing server configuration and user data. Database changes require a numbered migration and migration tests.

## Development setup

Requirements: Bun 1.4.5 or newer.

```sh
git clone https://github.com/astraquantlabs/Mail_Mod.git
cd Mail_Mod
bun install
cp .env.example .env
```

Set test/development credentials only in your local `.env`. Never use a production bot token in CI or share it in an issue, pull request, screenshot, or log.

## Checks

Run these before opening a pull request:

```sh
bun run typecheck
bun test
bun run lint
```

The repository CI also builds the Docker image. If your change affects deployment, migrations, or runtime behavior, test that path in a disposable environment.

## Contribution expectations

- Keep changes focused; avoid unrelated formatting or dependency churn.
- Add regression tests for bug fixes and tests for new policy/permission behavior.
- Do not weaken tests, safety checks, rate limits, or permission guards to make a change pass.
- Treat moderation false positives as user-impacting bugs. Include benign-text regression cases when changing automod.
- Use parameterized SQL and add a numbered migration for schema changes.
- Keep secrets, databases, logs, transcripts, and real user data out of commits.
- Document new environment variables, commands, permissions, and third-party data transfers.
- Do not claim a feature is production-ready without staging evidence.

## Pull request checklist

- [ ] The change has a clear, limited purpose.
- [ ] Tests cover the new behavior and important failure paths.
- [ ] `bun run typecheck`, `bun test`, and `bun run lint` pass.
- [ ] Database changes include a migration and compatibility notes.
- [ ] Documentation and configuration examples are updated.
- [ ] No secrets, private data, or generated runtime files are included.
- [ ] Security and privacy implications are described.

By submitting a contribution, you agree that your contribution is provided under the repository's existing license. The project license will not be changed retroactively by this guide.
