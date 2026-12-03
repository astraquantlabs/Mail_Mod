import { createClient, type RedisClientOptions } from 'redis';

export interface RedisClientLike {
  readonly isOpen: boolean;
  connect(): Promise<unknown>;
  ping(): Promise<string>;
  quit(): Promise<unknown>;
}

type RedisFactory = (options: RedisClientOptions) => RedisClientLike;

function validateRedisURL(redisURL: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(redisURL);
  } catch {
    throw new Error('Invalid Redis URL');
  }
  if (!['redis:', 'rediss:'].includes(parsed.protocol) || !parsed.hostname) {
    throw new Error('Invalid Redis URL');
  }
  return parsed;
}

export function createRedisClient(
  redisURL: string,
  factory: RedisFactory = (options) => createClient(options),
): RedisClientLike {
  validateRedisURL(redisURL);
  const options: RedisClientOptions = {
    url: redisURL,
    socket: {
      connectTimeout: 5000,
      reconnectStrategy: (retries) => {
        if (retries > 5) return new Error('Redis reconnect limit exceeded');
        return Math.min(retries * 250, 1250);
      },
    },
  };
  return factory(options);
}

export async function connectRedis(client: RedisClientLike): Promise<void> {
  try {
    if (!client.isOpen) await client.connect();
    const response = await client.ping();
    if (response !== 'PONG') throw new Error('Unexpected Redis PING response');
  } catch {
    if (client.isOpen) {
      try {
        await client.quit();
      } catch {
        // Startup already failed; preserve a sanitized error for the caller.
      }
    }
    throw new Error('Redis connection check failed');
  }
}

export async function closeRedis(client: RedisClientLike | undefined): Promise<void> {
  if (!client?.isOpen) return;
  await client.quit();
}
