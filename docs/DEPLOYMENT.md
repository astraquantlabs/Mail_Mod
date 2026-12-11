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

## 4. HeavenCloud (Bun runtime, no custom startup command)

When creating a HeavenCloud server, choose **Bun** from the runtime buttons. Do not choose Node.js: this project imports Bun's native `bun:sqlite` driver, which Node.js + `ts-node` cannot resolve. Python is also not supported.

Use the following panel configuration:

| Setting | Value |
| --- | --- |
| Runtime | Bun |
| Main File | `src/index.ts` |
| Working directory | Project root (the directory containing `package.json`) |
| Startup command | Keep HeavenCloud's generated Bun command unchanged |

`src/index.ts` is 13 characters, so it fits the 16-character Main File field. Upload or clone the complete repository into the project root; do not upload only `src/` or leave the files nested inside an extra archive folder. Set `DISCORD_TOKEN` and `DISCORD_APPLICATION_ID` in the panel's environment variables.

The selected Bun server template must run its normal dependency-install step before starting the entry point. Keep that default install step enabled. The application runs its numbered SQLite migrations automatically at startup. Do not run migrations manually and do not delete the persistent `data/` directory when updating the bot.

For a new Discord application, slash commands must be registered once. Use the panel's console to run `bun run register-commands` from the project root, or use an install/deploy step that runs it once. It is not necessary on every restart unless slash-command definitions change.

## 5. Other hosting panels and locked startup commands

For a panel whose project root is `/home/container`, the repository must be laid out as:

- `/home/container/package.json`
- `/home/container/src/index.ts`
- `/home/container/.env.example`

Recommended panel values when the fields are available:

- Main file: `src/index.ts`
- Working directory: `/home/container`
- Install/dependency command: `bash scripts/install.sh`
- Startup script (only if the host allows it): `bash scripts/start.sh`

### When the startup command cannot be edited

A locked startup command works only if the host's existing command already installs dependencies, or the host provides a separate install/build step. The repository cannot override an immutable host command.

For example, the following fixed command works without editing it when the project root and current working directory are both `/home/container`:

~~~bash
if [[ -d .git ]] && [[ 1 == "1" ]]; then git pull; fi
if [ -f /home/container/package.json ]; then bun install; fi
bun run src/index.ts
~~~

The package check uses an absolute path, but `bun install` and `bun run` use the current working directory. Set the panel's working directory to the folder containing `package.json`. Keep `package.json`, `src/index.ts`, and `node_modules/` in that same project root.

If the host's fixed command only runs `bun run src/index.ts`, with no install/build step and no automatic dependency installation, this repository cannot install missing dependencies from inside `src/index.ts`. Bun resolves its static imports before executing the entry point. Use a host that provides dependency installation or supports the Docker deployment below.

Do not blindly run `git pull` on every production restart if the host allows you to change that behavior. Automatic pulls can introduce unreviewed code during a restart.

## 6. Docker deployment (no panel startup command required)

Use this path on hosts that support Docker but do not expose startup-command configuration.

1. Copy `.env.example` to `.env`.
2. Set `DISCORD_TOKEN` and `DISCORD_APPLICATION_ID` in `.env`.
3. Run `docker compose up -d --build` from the repository root.
4. Keep the `data/` directory persistent.

Docker installs production dependencies while building the image and starts `src/index.ts`. Compose uses a named Docker volume (`bot-data`) for SQLite persistence, avoiding bind-mount ownership problems.

## 7. First start

1. Install production dependencies with `bash scripts/install.sh`, or use the host's install/build step.
2. Set `DISCORD_TOKEN` and `DISCORD_APPLICATION_ID` in the panel or in a private `.env` file.
3. Register slash commands once with `bun run register-commands`. This uses only production dependencies.
4. Start with `bash scripts/start.sh` (or the host's configured entry point). Database migrations are applied automatically during startup.
5. Confirm the log reports that the Discord client is ready.

The bot requires the Discord **Message Content Intent** and **Server Members Intent**. Guild Moderation and Guild Webhooks events are also used by security monitoring. Grant only the Discord permissions needed by the features you enable; anti-nuke attribution requires **View Audit Log**.

## 8. Persistence and upgrades

- Keep the configured SQLite database file and the `data/` directory on persistent storage.
- Do not delete the database when updating the source.
- Back up the SQLite database before upgrading.
- Install dependencies again after changing `package.json`.
- Review release notes before deploying updates.

## 9. Troubleshooting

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
