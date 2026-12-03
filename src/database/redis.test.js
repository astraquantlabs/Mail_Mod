import test from 'node:test';
import assert from 'node:assert/strict';
import { createRedisClient, connectRedis, closeRedis } from './redis.js';

test('creates Redis with bounded retry strategy', () => {
  let options;
  const fake = {
    status: 'wait',
    connect: async () => {},
    ping: async () => 'PONG',
    quit: async () => {},
  };
  const client = createRedisClient('rediss://default:fake@cache.example:6379', {
    RedisClass: class {
      constructor(_url, value) {
        options = value;
        return fake;
      }
    },
  });
  assert.equal(client, fake);
  assert.equal(options.lazyConnect, true);
  assert.equal(options.maxRetriesPerRequest, 3);
  assert.equal(options.retryStrategy(1), 250);
  assert.equal(options.retryStrategy(5), null);
});

test('rejects non-Redis URLs', () => {
  assert.throws(() => createRedisClient('https://example.com'), /REDIS_URL/);
});

test('connects and verifies PING', async () => {
  const calls = [];
  const client = {
    status: 'wait',
    connect: async () => {
      calls.push('connect');
      client.status = 'ready';
    },
    ping: async () => {
      calls.push('ping');
      return 'PONG';
    },
    quit: async () => {
      calls.push('quit');
    },
  };
  await connectRedis(client);
  assert.deepEqual(calls, ['connect', 'ping']);
});

test('closes connected Redis cleanly', async () => {
  let quit = false;
  await closeRedis({
    status: 'ready',
    quit: async () => {
      quit = true;
    },
  });
  assert.equal(quit, true);
});
