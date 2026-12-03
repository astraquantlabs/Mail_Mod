import process from 'node:process';
import { clearTimeout, setTimeout } from 'node:timers';
import { Client, Events, GatewayIntentBits } from 'discord.js';
import { createPostgresPool, closePostgres } from '../database/postgres.js';
import { createCommandAuthorizer } from '../auth/authorize.js';
import { createGuildPolicyStore } from '../store/guild-policy.js';
import { loadConfig } from '../utils/config.js';
import { createLogger } from '../utils/logger.js';
import { createCommandRegistry } from './command-registry.js';
import { createCommandDispatcher } from './dispatch.js';

const READY_TIMEOUT_MS = 30_000;

export function createBotClient() {
  return new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      // Required for the requested ! prefix command interface. Enable Message Content
      // in the Discord Developer Portal before inviting/deploying this bot.
      GatewayIntentBits.MessageContent,
    ],
    allowedMentions: { parse: [], repliedUser: false },
    failIfNotExists: false,
  });
}

export async function startBotWorker({
  config,
  logger,
  client = createBotClient(),
  authorize,
  pool,
  installSignalHandlers = false,
}) {
  if (!config?.discordToken) throw new TypeError('Discord token is required');
  if (!logger) throw new TypeError('Logger is required');

  let databasePool = pool;
  let ownsPool = false;
  let commandAuthorizer = authorize;

  try {
    if (typeof commandAuthorizer !== 'function' && config.databaseUrl) {
      if (!databasePool) {
        databasePool = createPostgresPool(config);
        ownsPool = true;
      }
      commandAuthorizer = createCommandAuthorizer({
        policyStore: createGuildPolicyStore(databasePool),
        logger,
      });
    }

    // Runtime never falls back to allow-all. Missing database/auth wiring denies every command.
    if (typeof commandAuthorizer !== 'function') commandAuthorizer = async () => false;

    const registry = createCommandRegistry();
    const dispatcher = createCommandDispatcher({
      registry,
      prefix: config.commandPrefix,
      authorize: commandAuthorizer,
      logger,
    });
    client.on(Events.MessageCreate, (message) => {
      void dispatcher
        .handleMessage(message)
        .catch((error) => logger.error('Prefix command dispatch failed', { error }));
    });
    client.on(Events.InteractionCreate, (interaction) => {
      void dispatcher
        .handleInteraction(interaction)
        .catch((error) => logger.error('Slash command dispatch failed', { error }));
    });

    client.on(Events.Error, (error) => logger.error('Discord client emitted an error', { error }));
    client.on(Events.Warn, (warning) => logger.warn('Discord client warning', { warning }));
    client.on(Events.ShardError, (error, shardId) =>
      logger.error('Discord shard error', { error, shardId }),
    );
    client.on(Events.ShardDisconnect, (_event, shardId) =>
      logger.warn('Discord shard disconnected', { shardId }),
    );
    client.on(Events.ShardReconnecting, (shardId) =>
      logger.info('Discord shard reconnecting', { shardId }),
    );
    client.once(Events.ClientReady, (readyClient) => {
      logger.info('Discord gateway ready', {
        userId: readyClient.user.id,
        tag: readyClient.user.tag,
        shardIds: [...readyClient.ws.shards.keys()],
      });
    });

    let timeout;
    try {
      const ready = new Promise((resolve, reject) => {
        const onReady = () => resolve();
        client.once(Events.ClientReady, onReady);
        timeout = setTimeout(() => {
          client.off(Events.ClientReady, onReady);
          reject(new Error('Discord gateway readiness timed out'));
        }, READY_TIMEOUT_MS);
        timeout.unref?.();
      });
      await client.login(config.discordToken);
      if (!client.isReady()) await ready;
    } finally {
      if (timeout) clearTimeout(timeout);
    }

    let shutdownPromise;
    const shutdown = () => {
      shutdownPromise ??= (async () => {
        client.destroy();
        if (ownsPool) await closePostgres(databasePool);
      })();
      return shutdownPromise;
    };
    Object.defineProperty(client, 'shutdown', {
      configurable: true,
      value: shutdown,
    });

    if (installSignalHandlers) {
      const onSignal = () => {
        void shutdown().catch((error) => {
          logger.error('Discord worker shutdown failed', { error });
          process.exitCode = 1;
        });
      };
      process.once('SIGINT', onSignal);
      process.once('SIGTERM', onSignal);
    }

    return client;
  } catch (error) {
    client.destroy();
    if (ownsPool) {
      try {
        await closePostgres(databasePool);
      } catch (closeError) {
        logger.error('Failed to close authorization database pool after startup error', {
          error: closeError,
        });
      }
    }
    throw error;
  }
}

// ShardingManager starts this file in each child process. Without this bootstrap,
// the child would load exports but never establish a Discord gateway connection.
if (process.env.SHARD_ID !== undefined) {
  const logger = createLogger();
  startBotWorker({ config: loadConfig(), logger, installSignalHandlers: true }).catch((error) => {
    logger.fatal('Discord shard worker failed to start', { error });
    process.exitCode = 1;
  });
}
