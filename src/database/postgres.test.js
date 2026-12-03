import test from 'node:test';
import assert from 'node:assert/strict';
import { createPostgresPool, pingPostgres } from './postgres.js';

test('creates a bounded PostgreSQL pool with certificate verification', () => {
  let options;
  const fakePool = { query: async () => ({ rows: [{ ok: 1 }] }), end: async () => {} };
  const pool = createPostgresPool(
    {
      databaseUrl: 'postgresql://bot:fake@db.example:5432/app?sslmode=require',
    },
    (value) => {
      options = value;
      return fakePool;
    },
  );
  assert.equal(pool, fakePool);
  assert.equal(options.max, 5);
  assert.equal(options.connectionTimeoutMillis, 5000);
  assert.deepEqual(options.ssl, { rejectUnauthorized: true });
});

test('rejects insecure or malformed PostgreSQL URLs before creating a pool', () => {
  let called = false;
  assert.throws(
    () =>
      createPostgresPool({ databaseUrl: 'http://localhost' }, () => {
        called = true;
        return {};
      }),
    /DATABASE_URL/,
  );
  assert.equal(called, false);
  assert.throws(
    () =>
      createPostgresPool({
        databaseUrl: 'postgresql://bot:fake@db.example/app?sslmode=disable',
      }),
    /sslmode/,
  );
});

test('pings PostgreSQL and propagates query failures', async () => {
  let sql;
  await pingPostgres({
    query: async (value) => {
      sql = value;
      return { rows: [] };
    },
  });
  assert.equal(sql, 'SELECT 1');
  await assert.rejects(
    () =>
      pingPostgres({
        query: async () => {
          throw new Error('offline');
        },
      }),
    /offline/,
  );
});
