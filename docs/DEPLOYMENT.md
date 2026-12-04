# Deployment guide

This guide covers Linux hosts, common Pterodactyl-style panels, and Docker. The project root is the directory containing `package.json`, `src/`, and `.env.example`.

## 1. Requirements

- Bun 1.4.5 or newer for direct Bun deployments.
- Outbound network access to Discord and configured optional API providers.
- A persistent writable directory for the SQLite database.
- A Discord application with a bot token.

Node.js and npm are not required for direct Bun deployments.

## 2. Get the source

Clone the repository into the server's working directory, or upload the repository contents and extract them directly there.

Correct layout:

~~~text
server-root/
├── package.json
├── .env.example
├── src/
│   └── index.ts
├── scripts/
└── data/
~~~

Incorrect layout (unless the panel working directory is changed to the nested folder):

~~~text
server-root/
└── Mail_Mod-main/
    ├── package.json
    └── src/
~~~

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

## 4. Hosting panels and locked startup commands

For a panel whose project root is `/home/container`, the repository must be laid out as:

- `/home/container/package.json`
- `/home/container/src/index.ts`
- `/home/container/.env.example`

Recommended panel values when the fields are available:

- Main file: `src/index.ts`
- Working directory: `/home/container`
- Install/dependency command: `bash scripts/install.sh`
- Startup command (if editable): `bash scripts/start.sh`

### When the startup command cannot be edited

A locked startup command is not inherently a problem. The host must still install dependencies before starting the application, either through its built-in install/build step or through a fixed command that already runs `bun install`.

For example, this fixed command works without editing it, provided the repository root is `/home/container`:

~~~bash
if [[ -d .git ]] && [[ 1 == "1" ]]; then git pull; fi
if [ -f /home/container/package.json ]; then bun install; fi
bun run src/index.ts
~~~

The `package.json` check is absolute, but `bun install` runs in the current working directory. Therefore the panel's working directory must also be `/home/container`. Both conditions matter.

If the host's immutable command is only `bun run src/index.ts`, and the host has no separate install/build step or automatic dependency installation, the bot cannot repair missing dependencies from inside `src/index.ts`: Bun resolves static imports before executing that file. Choose a host/runtime with a dependency-install step or use Docker where supported. Do not work around this by installing packages globally.

Avoid blindly running `git pull` on every restart in production. Pin a reviewed release/commit where the host allows it; automatic pulls can introduce unreviewed changes during a restart.

## 5. Docker deployment (no panel startup command required)

Use this path on hosts that support Docker but do not expose startup-command configuration.

1. Copy `.env.example` to `.env`.
2. Set `DISCORD_TOKEN` and `DISCORD_APPLICATION_ID` in `.env`.
3. Run `docker compose up -d --build` from the repository root.
4. Keep the `data/` directory persistent.

Docker installs production dependencies while building the image and starts `src/index.ts`. Compose uses a named Docker volume (`bot-data`) for SQLite persistence, avoiding bind-mount ownership problems.

## 6. First start

1. Install production dependencies with `bash scripts/install.sh`, or use the host's install/build step.
2. Set `DISCORD_TOKEN` and `DISCORD_APPLICATION_ID` in the panel or in a private `.env` file.
3. Register slash commands once with `bun run register-commands`. This uses only production dependencies.
4. Start with `bash scripts/start.sh` (or the host's configured entry point). Database migrations are applied automatically during startup.
5. Confirm the log reports that the Discord client is ready.

The bot requires the Discord **Message Content Intent** and **Server Members Intent**. Guild Moderation and Guild Webhooks events are also used by security monitoring. Grant only the Discord permissions needed by the features you enable; anti-nuke attribution requires **View Audit Log**.

## 7. Persistence and upgrades

- Keep the configured SQLite database file and the `data/` directory on persistent storage.
- Do not delete the database when updating the source.
- Back up the SQLite database before upgrading.
- Install dependencies again after changing `package.json`.
- Review release notes before deploying updates.

## 8. Troubleshooting

### `Cannot find package 'discord.js'`

The dependency installation did not run successfully, or the process is starting from a different directory.

- Confirm `package.json` exists at the same level as `src/`.
- Confirm the panel's current working directory is the project root.
- Run `bash scripts/install.sh` in the project root if the host exposes a console/install step.
- Check the installation log for DNS/network failures, disk quota errors, and write-permission errors.
- Do not install `discord.js` globally; Bun resolves the project's local dependencies.

### `package.json is missing`

The archive was extracted with an extra nested folder, or the panel is using the wrong working directory. Move the repository contents so `package.json` and `src/` are at the project root, or change the panel's working directory to the folder that contains them.

### Missing or invalid Discord credentials

Set both `DISCORD_TOKEN` and `DISCORD_APPLICATION_ID`. The application ID must be the numeric Discord application ID, not a bot username or server ID. Regenerate a leaked token immediately.

### Slash commands do not appear

Run `bun run register-commands` from the project root using the configured token and application ID. Allow Discord time to propagate global commands, or use the project's documented registration workflow if it supports guild-scoped registration.

### Database permission errors

Make sure the process can write to the directory containing `DATABASE_PATH`. On a panel, use a path inside the persistent server directory rather than a read-only system directory.
