import test from 'node:test';
import assert from 'node:assert/strict';
import { withGuildTransaction, withServiceTransaction } from './postgres.js';

function fakePool() {
  const calls = [];
  const client = {
    async query(sql, values = []) {
      calls.push({ sql, values });
      return { rows: [] };
    },
    release() {
      calls.push({ sql: 'RELEASE' });
    },
  };
  return { calls, client, pool: { connect: async () => client } };
}

test('scopes dashboard transactions to the verified user and selected guild', async () => {
  const { calls, pool } = fakePool();
  const result = await withGuildTransaction(
    pool,
    {
      userId: 'a5a5a5a5-1111-4111-8111-a5a5a5a5a5a5',
      guildId: '12345678901234567',
    },
    async (client) => {
      await client.query('SELECT current_setting');
      return 'ok';
    },
  );
  assert.equal(result, 'ok');
  assert.equal(calls[0].sql, 'BEGIN');
  assert.equal(calls[1].sql, 'SET LOCAL ROLE authenticated');
  assert.match(calls[2].sql, /set_config\('request.jwt.claim.sub'/);
  assert.deepEqual(calls[2].values, [
    'a5a5a5a5-1111-4111-8111-a5a5a5a5a5a5',
    JSON.stringify({ sub: 'a5a5a5a5-1111-4111-8111-a5a5a5a5a5a5', role: 'authenticated' }),
    '12345678901234567',
  ]);
  assert.equal(calls.at(-2).sql, 'COMMIT');
  assert.equal(calls.at(-1).sql, 'RELEASE');
});

test('rejects unverified or malformed tenant identities before acquiring a connection', async () => {
  let acquired = false;
  const pool = {
    connect: async () => {
      acquired = true;
      throw new Error('should not connect');
    },
  };
  await assert.rejects(
    () =>
      withGuildTransaction(
        pool,
        {
          userId: 'not-a-uuid',
          guildId: '12345678901234567',
        },
        async () => {},
      ),
    /Invalid tenant identity/,
  );
  assert.equal(acquired, false);
});

test('rolls back a failed dashboard operation and always releases its connection', async () => {
  const { calls, pool } = fakePool();
  await assert.rejects(
    () =>
      withGuildTransaction(
        pool,
        {
          userId: 'a5a5a5a5-1111-4111-8111-a5a5a5a5a5a5',
          guildId: '12345678901234567',
        },
        async () => {
          throw new Error('operation failed');
        },
      ),
    /operation failed/,
  );
  assert.ok(calls.some((call) => call.sql === 'ROLLBACK'));
  assert.equal(calls.at(-1).sql, 'RELEASE');
});

test('service transactions commit and roll back without browser identity', async () => {
  const success = fakePool();
  await withServiceTransaction(success.pool, async () => 'saved');
  assert.equal(success.calls.at(-2).sql, 'COMMIT');

  const failure = fakePool();
  await assert.rejects(
    () =>
      withServiceTransaction(failure.pool, async () => {
        throw new Error('storage failure');
      }),
    /storage failure/,
  );
  assert.ok(failure.calls.some((call) => call.sql === 'ROLLBACK'));
});
