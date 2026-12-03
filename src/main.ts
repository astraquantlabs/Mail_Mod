import { once } from 'node:events';
import Fastify from 'fastify';
import { Client, Events, GatewayIntentBits } from 'discord.js';
import { loadConfig } from './config/env.js';
import { createLogger } from './shared/logger.js';
import { createPostgresPool, pingPostgres } from './store/postgres.js';
import { createRedisClient, connectRedis, closeRedis } from './store/redis.js';
import { checkDependencies } from './store/health.js';
import { startRuntime, type RuntimeHandle } from './lifecycle.js';

const config = loadConfig(process.env);
const logger = createLogger(config.logLevel);
const postgres = createPostgresPool(config.supabaseDbUrl);
const redis = config.redisUrl ? createRedisClient(config.redisUrl) : undefined;
const discord = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});
const http = Fastify({
  logger: false,
  trustProxy: false,
  bodyLimit: 1024 * 1024,
  requestTimeout: config.httpRequestTimeoutMs,
});

http.get('/health/live', async (_request, reply) => reply.code(200).send({ status: 'ok' }));
http.get('/health/ready', async (_request, reply) => {
  const health = await checkDependencies({
    postgres: () => pingPostgres(postgres),
    redis: async () => {
      if (!redis) throw new Error('Redis is not configured');
      if (!redis.isOpen) throw new Error('Redis is not connected');
      return redis.ping();
    },
  });
  const discordReady = discord.isReady();
  const ready = health.ready && discordReady;
  return reply.code(ready ? 200 : 503).send({
    status: ready ? 'ready' : 'not_ready',
    dependencies: health,
    discord: discordReady ? 'ok' : 'error',
  });
});

discord.once(Events.ClientReady, (client) => {
  logger.info('Discord gateway ready', { userId: client.user.id, tag: client.user.tag });
});
discord.on(Events.Error, () => logger.error('Discord client error'));
discord.on(Events.Warn, (warning) => logger.warn('Discord client warning', { warning }));

let runtime: RuntimeHandle | undefined;
let shuttingDown = false;

async function start(): Promise<void> {
  runtime = await startRuntime({
    connectDatabase: async () => {
      await pingPostgres(postgres);
      logger.info('PostgreSQL connection verified');
    },
    connectRedis: async () => {
      if (!redis) {
        if (config.appEnv === 'production') throw new Error('REDIS_URL is required in production');
        logger.warn('Redis is not configured; readiness will remain false');
        return;
      }
      await connectRedis(redis);
      logger.info('Redis connection verified');
    },
    loginDiscord: async () => {
      const ready = once(discord, Events.ClientReady);
      await discord.login(config.discordToken);
      if (!discord.isReady()) {
        await Promise.race([
          ready,
          new Promise<never>((_resolve, reject) =>
            setTimeout(
              () => reject(new Error('Discord gateway readiness timed out')),
              30000,
            ).unref(),
          ),
        ]);
      }
    },
    startHttp: async () => {
      await http.listen({ host: '0.0.0.0', port: config.port });
      logger.info('HTTP server listening', { port: config.port });
    },
    closeHttp: async () => {
      await http.close();
    },
    closeDiscord: async () => {
      discord.destroy();
    },
    closeRedis: async () => {
      await closeRedis(redis);
    },
    closeDatabase: async () => {
      await postgres.end();
    },
  });
}

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('Shutdown requested', { signal });
  try {
    await runtime?.close();
    process.exitCode = 0;
  } catch {
    logger.error('One or more services failed during shutdown');
    process.exitCode = 1;
  }
}

process.once('SIGINT', () => {
  void shutdown('SIGINT');
});
process.once('SIGTERM', () => {
  void shutdown('SIGTERM');
});

start().catch(() => {
  logger.error('Application startup failed');
  process.exitCode = 1;
});
