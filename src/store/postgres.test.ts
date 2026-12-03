import test from 'node:test';
import assert from 'node:assert/strict';
import { createPostgresPool, pingPostgres, type PostgresPoolLike } from './postgres.ts';

test('creates a bounded PostgreSQL pool with TLS-required connection settings', () => {
  let captured: Record<string, unknown> | undefined;
  const fakePool: PostgresPoolLike = {
    query: async () => ({ rows: [{ ok: 1 }] }),
    end: async () => undefined,
  };

  const pool = createPostgresPool(
    'postgresql://user:password@db.example.com:5432/postgres?sslmode=require',
    (options) => {
      captured = options as Record<string, unknown>;
      return fakePool;
    },
  );

  assert.equal(pool, fakePool);
  assert.equal(captured?.max, 5);
  assert.equal(captured?.connectionTimeoutMillis, 5000);
  assert.equal(captured?.idleTimeoutMillis, 10000);
  assert.equal(captured?.allowExitOnIdle, true);
  assert.equal(captured?.application_name, 'program-bot-node');
  assert.deepEqual(captured?.ssl, { rejectUnauthorized: true });
});

test('rejects non-PostgreSQL connection URLs before creating a pool', () => {
  let called = false;
  assert.throws(
    () =>
      createPostgresPool('https://example.com', () => {
        called = true;
        return { query: async () => undefined, end: async () => undefined };
      }),
    /PostgreSQL URL/,
  );
  assert.equal(called, false);
});

test('rejects PostgreSQL URLs without an explicit TLS mode', () => {
  assert.throws(
    () => createPostgresPool('postgresql://user:password@db.example.com/postgres'),
    /sslmode=require/,
  );
});

test('uses the pool query method for a lightweight readiness ping', async () => {
  let queryText = '';
  const pool: PostgresPoolLike = {
    query: async (text) => {
      queryText = text;
      return { rows: [{ '?column?': 1 }] };
    },
    end: async () => undefined,
  };

  await pingPostgres(pool);
  assert.equal(queryText, 'SELECT 1');
});

test('propagates readiness query failures without exposing connection details', async () => {
  const pool: PostgresPoolLike = {
    query: async () => {
      throw new Error('database unavailable');
    },
    end: async () => undefined,
  };

  await assert.rejects(() => pingPostgres(pool), /database unavailable/);
});
