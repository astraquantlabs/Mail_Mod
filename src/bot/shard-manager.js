import process from 'node:process';
import { URL, pathToFileURL } from 'node:url';
import { ShardingManager } from 'discord.js';
import { loadConfig } from '../utils/config.js';
import { createLogger } from '../utils/logger.js';

export function createShardManager({
  config,
  logger,
  managerFactory = (file, options) => new ShardingManager(file, options),
}) {
  if (!config?.discordToken) throw new TypeError('Discord token is required');
  if (!logger) throw new TypeError('Logger is required');

  const manager = managerFactory(new URL('./worker.js', import.meta.url), {
    token: config.discordToken,
    totalShards: config.shardCount === 1 ? 1 : config.shardCount,
    mode: 'process',
    respawn: true,
  });

  manager.on('shardCreate', (shard) => {
    logger.info('Discord shard process created', { shardId: shard.id });
    shard.on('ready', () => logger.info('Discord shard ready', { shardId: shard.id }));
    shard.on('death', (processInfo) =>
      logger.warn('Discord shard process exited', { shardId: shard.id, code: processInfo?.code }),
    );
    shard.on('error', (error) =>
      logger.error('Discord shard process error', { shardId: shard.id, error }),
    );
  });

  return manager;
}

export async function runShardManager({ config = loadConfig(), logger = createLogger() } = {}) {
  const manager = createShardManager({ config, logger });
  let shutdownPromise;
  const shutdown = (signal = 'shutdown') => {
    shutdownPromise ??= (async () => {
      logger.info('Shard manager shutdown requested', { signal });
      await Promise.allSettled(manager.shards.map((shard) => shard.kill()));
    })();
    return shutdownPromise;
  };

  const onSignal = (signal) => {
    void shutdown(signal).catch((error) => {
      logger.error('Shard manager shutdown failed', { error });
      process.exitCode = 1;
    });
  };
  const onFatal = (error, event) => {
    logger.fatal('Fatal process-level error', { event, error });
    process.exitCode = 1;
    onSignal(event);
  };

  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);
  process.once('unhandledRejection', (reason) => onFatal(reason, 'unhandledRejection'));
  process.once('uncaughtException', (error) => onFatal(error, 'uncaughtException'));

  try {
    await manager.spawn({ timeout: 60_000 });
    logger.info('Discord shard manager started', { shardCount: manager.shards.size });
  } catch (error) {
    logger.fatal('Discord shard manager failed to start', { error });
    await shutdown('startup-failure');
    throw error;
  }

  return Object.freeze({
    manager,
    shutdown,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runShardManager().catch(() => {
    process.exitCode = 1;
  });
}
