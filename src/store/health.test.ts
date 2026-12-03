import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDependencies } from './health.ts';

test('reports PostgreSQL and Redis readiness independently', async () => {
  const result = await checkDependencies({
    postgres: async () => undefined,
    redis: async () => undefined,
  });

  assert.deepEqual(result, {
    postgres: 'ok',
    redis: 'ok',
    ready: true,
  });
});

test('marks readiness false when either dependency is unavailable', async () => {
  const result = await checkDependencies({
    postgres: async () => undefined,
    redis: async () => {
      throw new Error('secret-bearing Redis connection URL');
    },
  });

  assert.deepEqual(result, {
    postgres: 'ok',
    redis: 'error',
    ready: false,
  });
  assert.equal(JSON.stringify(result).includes('secret-bearing'), false);
});

test('checks both dependencies even if PostgreSQL fails', async () => {
  let redisChecked = false;
  const result = await checkDependencies({
    postgres: async () => {
      throw new Error('PostgreSQL unavailable');
    },
    redis: async () => {
      redisChecked = true;
    },
  });

  assert.equal(redisChecked, true);
  assert.equal(result.postgres, 'error');
  assert.equal(result.redis, 'ok');
  assert.equal(result.ready, false);
});
