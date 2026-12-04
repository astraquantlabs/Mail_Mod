# Deployment guide

This guide covers a normal Linux host and common Pterodactyl-style panels. The project root is the directory containing `package.json`, `src/`, and `.env.example`.

## 1. Requirements

- Bun 1.4.5 or newer.
- Outbound network access to Discord and the configured optional API providers.
- A persistent writable directory for the SQLite database.
- A Discord application with a bot token.

Node.js and npm are not required.

## 2. Get the source

Clone the repository into the server's working directory, or upload the repository contents and extract them directly there.

Correct layout:

```text
server-root/
├── package.json
├── .env.example
├── src/
│   └── index.ts
└── data/
```

Incorrect layout (unless the panel working directory is changed to the nested folder):

```text
server-root/
└── Mail_Mod-main/
    ├── package.json
    └── src/
```

Do not upload only `src/`. The package manifest is required to install `discord.js`, `pino`, and `zod`.

## 3. Configure environment variables

Set these in the hosting panel's environment-variable page:

| Variable | Required | Purpose |
| --- | --- | --- |
| `DISCORD_TOKEN` | Yes | Bot token; keep it secret |
| `DISCORD_APPLICATION_ID` | Yes | Discord application ID |
| `DATABASE_PATH` | No | Defaults to `./data/programming-bot.sqlite` |
| `NODE_ENV` | No | Defaults to `production` |
| `LOG_LEVEL` | No | Defaults to `info` |
| `GITHUB_TOKEN` | No | Higher GitHub API rate limits |
| `OPENAI_API_KEY` | No | Optional automod review |
| `GOOGLE_SAFE_BROWSING_API_KEY` | No | Optional URL reputation checks |

Alternatively, copy `.env.example` to `.env` in the project root and edit it. Never publish or commit `.env`.

## 4. Hosting-panel settings

For a panel whose working directory is `/home/container`:

- Main file: `src/index.ts`
- Install command: `cd /home/container && bash scripts/install.sh`
- Startup command: `cd /home/container && bash scripts/start.sh`
- Main file field (if the panel requires one): `src/index.ts`
- Working directory: `/home/container`

If the panel has a single combined startup command and no separate install step, use:

```sh
cd /home/container || exit 1
bash scripts/start.sh
```

Replace `/home/container` if the host uses another project root. The key rule is that dependency installation and startup must run from the same directory as `package.json`.

For production, deploy a reviewed release or commit. Avoid blindly running `git pull` on every restart: an unreviewed update can change code while the bot is restarting.

## 5. First start

1. Install production dependencies with `bash scripts/install.sh`.
2. Set `DISCORD_TOKEN` and `DISCORD_APPLICATION_ID` in the panel or in a private `.env` file.
3. Register slash commands once with `bun run register-commands`. This uses only production dependencies.
4. Start with `bash scripts/start.sh`. Database migrations are applied automatically during startup.
5. Confirm the log reports that the Discord client is ready.

The bot requires the Discord **Message Content Intent** and **Server Members Intent**. Guild Moderation and Guild Webhooks events are also used by security monitoring. Grant only the Discord permissions needed by the features you enable; anti-nuke attribution requires **View Audit Log**.

## 6. Persistence and upgrades

- Keep the configured SQLite database file and the `data/` directory on persistent storage.
- Do not delete the database when updating the source.
- Back up the SQLite database before upgrading.
- Install dependencies again after changing `package.json`.
- Review release notes before deploying updates.

## 7. Troubleshooting

### `Cannot find package 'discord.js'`

The dependency installation did not run successfully in the project root, or the process is starting from a different directory.

- Confirm `package.json` exists at the same level as `src/`.
- Run `bash scripts/install.sh` from the repository checkout; it resolves the project root from its own location.
- Start with `bash scripts/start.sh`, which changes to the repository root before launching Bun.
- Do not solve this by installing `discord.js` globally; Bun resolves the project's local dependencies.

### `package.json is missing`

The archive was extracted with an extra nested folder, or the panel is using the wrong working directory. Move the repository contents so `package.json` and `src/` are at the project root, or change the panel's working directory to the folder that contains them.

### Missing or invalid Discord credentials

Set both `DISCORD_TOKEN` and `DISCORD_APPLICATION_ID`. The application ID must be the numeric Discord application ID, not a bot username or server ID. Regenerate a leaked token immediately.

### Slash commands do not appear

Run `bun run register-commands` from the project root using the configured token and application ID. Allow Discord time to propagate global commands, or use the project's documented registration workflow if it supports guild-scoped registration.

### Database permission errors

Make sure the process can write to the directory containing `DATABASE_PATH`. On a panel, use a path inside the persistent server directory rather than a read-only system directory.
