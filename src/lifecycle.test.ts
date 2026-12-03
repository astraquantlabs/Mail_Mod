import test from 'node:test';
import assert from 'node:assert/strict';
import { startRuntime, type RuntimeServices } from './lifecycle.ts';

function services(calls: string[]): RuntimeServices {
  return {
    connectDatabase: async () => {
      calls.push('db:start');
    },
    connectRedis: async () => {
      calls.push('redis:start');
    },
    loginDiscord: async () => {
      calls.push('discord:start');
    },
    startHttp: async () => {
      calls.push('http:start');
    },
    closeHttp: async () => {
      calls.push('http:stop');
    },
    closeDiscord: async () => {
      calls.push('discord:stop');
    },
    closeRedis: async () => {
      calls.push('redis:stop');
    },
    closeDatabase: async () => {
      calls.push('db:stop');
    },
  };
}

test('starts services in dependency order and closes in reverse order', async () => {
  const calls: string[] = [];
  const runtime = await startRuntime(services(calls));
  await runtime.close();
  assert.deepEqual(calls, [
    'db:start',
    'redis:start',
    'discord:start',
    'http:start',
    'http:stop',
    'discord:stop',
    'redis:stop',
    'db:stop',
  ]);
});

test('unwinds only successfully started services after startup failure', async () => {
  const calls: string[] = [];
  const deps = services(calls);
  deps.loginDiscord = async () => {
    calls.push('discord:start');
    throw new Error('gateway failed');
  };
  await assert.rejects(() => startRuntime(deps), /gateway failed/);
  assert.deepEqual(calls, ['db:start', 'redis:start', 'discord:start', 'redis:stop', 'db:stop']);
});

test('shutdown is idempotent', async () => {
  const calls: string[] = [];
  const runtime = await startRuntime(services(calls));
  await Promise.all([runtime.close(), runtime.close()]);
  assert.equal(calls.filter((call) => call === 'db:stop').length, 1);
});

test('attempts every cleanup action even when one close operation fails', async () => {
  const calls: string[] = [];
  const deps = services(calls);
  deps.closeDiscord = async () => {
    calls.push('discord:stop');
    throw new Error('close failed');
  };
  const runtime = await startRuntime(deps);
  await assert.rejects(() => runtime.close(), AggregateError);
  assert.ok(calls.includes('db:stop'));
  assert.ok(calls.includes('redis:stop'));
});
