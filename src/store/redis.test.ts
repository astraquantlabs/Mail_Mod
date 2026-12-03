import test from 'node:test';
import assert from 'node:assert/strict';
import { createRedisClient, connectRedis, type RedisClientLike } from './redis.ts';

test('creates a Redis client with bounded socket timeouts and retries', () => {
  let captured: Record<string, unknown> | undefined;
  const fakeClient: RedisClientLike = {
    isOpen: false,
    connect: async () => undefined,
    ping: async () => 'PONG',
    quit: async () => undefined,
  };

  const client = createRedisClient(
    'rediss://default:password@cache.example.com:6379',
    (options) => {
      captured = options as Record<string, unknown>;
      return fakeClient;
    },
  );

  assert.equal(client, fakeClient);
  const socket = captured?.socket as Record<string, unknown>;
  assert.equal(socket.connectTimeout, 5000);
  const reconnectStrategy = socket.reconnectStrategy as (retries: number) => number | Error;
  assert.equal(reconnectStrategy(1), 250);
  assert.equal(reconnectStrategy(5), 1250);
  assert.ok(reconnectStrategy(6) instanceof Error);
});

test('rejects invalid Redis schemes before creating a client', () => {
  let called = false;
  assert.throws(
    () =>
      createRedisClient('http://cache.example.com', () => {
        called = true;
        return {
          isOpen: false,
          connect: async () => undefined,
          ping: async () => 'PONG',
          quit: async () => undefined,
        };
      }),
    /Redis URL/,
  );
  assert.equal(called, false);
});

test('connects and verifies Redis with PING', async () => {
  const calls: string[] = [];
  const client: RedisClientLike = {
    isOpen: false,
    connect: async () => {
      calls.push('connect');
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

test('closes a partially connected client when startup ping fails', async () => {
  const calls: string[] = [];
  const client: RedisClientLike = {
    isOpen: true,
    connect: async () => {
      calls.push('connect');
    },
    ping: async () => {
      throw new Error('PING failed');
    },
    quit: async () => {
      calls.push('quit');
    },
  };

  await assert.rejects(() => connectRedis(client), /Redis connection check failed/);
  assert.deepEqual(calls, ['quit']);
});

test('does not attempt to quit a client that never opened', async () => {
  let quitCalled = false;
  const client: RedisClientLike = {
    isOpen: false,
    connect: async () => {
      throw new Error('connect failed');
    },
    ping: async () => 'PONG',
    quit: async () => {
      quitCalled = true;
    },
  };

  await assert.rejects(() => connectRedis(client), /Redis connection check failed/);
  assert.equal(quitCalled, false);
});
