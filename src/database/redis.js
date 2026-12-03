import { URL } from 'node:url';
import Redis from 'ioredis';

export function createRedisClient(redisUrl, { RedisClass = Redis } = {}) {
  let parsed;
  try {
    parsed = new URL(redisUrl);
  } catch {
    throw new Error('Invalid REDIS_URL');
  }
  if (!['redis:', 'rediss:'].includes(parsed.protocol) || !parsed.hostname) {
    throw new Error('Invalid REDIS_URL');
  }

  return new RedisClass(redisUrl, {
    lazyConnect: true,
    enableReadyCheck: true,
    maxRetriesPerRequest: 3,
    connectTimeout: 5000,
    commandTimeout: 5000,
    retryStrategy(retries) {
      if (retries >= 5) return null;
      return Math.min(retries * 250, 1000);
    },
  });
}

export async function connectRedis(client) {
  try {
    if (client.status === 'wait' || client.status === 'end') await client.connect();
    const response = await client.ping();
    if (response !== 'PONG') throw new Error('Unexpected Redis PING response');
  } catch {
    try {
      if (client.status !== 'end') client.disconnect();
    } catch {
      // Keep startup errors independent from cleanup errors.
    }
    throw new Error('Redis connection check failed');
  }
}

export async function closeRedis(client) {
  if (!client || client.status === 'end') return;
  if (
    client.status === 'ready' ||
    client.status === 'connect' ||
    client.status === 'reconnecting'
  ) {
    await client.quit();
  } else {
    client.disconnect();
  }
}
