import test from 'node:test';
import assert from 'node:assert/strict';
import {
  withGuildTransaction,
  type PostgresPoolLike,
  type PostgresClientLike,
} from './postgres.ts';

function makePool(failAt?: string): { pool: PostgresPoolLike; calls: string[]; released: number } {
  const calls: string[] = [];
  let released = 0;
  const client: PostgresClientLike = {
    query: async (sql: string, values?: readonly unknown[]) => {
      calls.push(sql + (values ? ':' + JSON.stringify(values) : ''));
      if (sql === failAt) throw new Error('transaction failed');
      return { rows: [] };
    },
    release: () => {
      released += 1;
    },
  };
  return {
    pool: {
      query: async () => ({ rows: [] }),
      connect: async () => client,
      end: async () => undefined,
    },
    calls,
    get released() {
      return released;
    },
  };
}

test('sets authenticated identity and guild context transaction-locally', async () => {
  const fake = makePool();
  const result = await withGuildTransaction(
    fake.pool,
    { userId: '123e4567-e89b-12d3-a456-426614174000', guildId: '12345678901234567' },
    async () => 'ok',
  );

  assert.equal(result, 'ok');
  assert.equal(fake.calls[0], 'BEGIN');
  assert.ok(fake.calls.some((call) => call.startsWith('SET LOCAL ROLE authenticated')));
  assert.ok(fake.calls.some((call) => call.includes('request.jwt.claim.sub')));
  assert.ok(fake.calls.some((call) => call.includes('app.current_guild_id')));
  assert.equal(fake.calls.at(-1), 'COMMIT');
  assert.equal(fake.released, 1);
});

test('rolls back and releases the connection when a tenant operation fails', async () => {
  const fake = makePool();
  await assert.rejects(
    () =>
      withGuildTransaction(
        fake.pool,
        { userId: '123e4567-e89b-12d3-a456-426614174000', guildId: '12345678901234567' },
        async () => {
          throw new Error('operation failed');
        },
      ),
    /operation failed/,
  );
  assert.ok(fake.calls.includes('ROLLBACK'));
  assert.equal(fake.released, 1);
});

test('rejects invalid tenant identity before acquiring a connection', async () => {
  let acquired = false;
  const pool: PostgresPoolLike = {
    query: async () => ({ rows: [] }),
    connect: async () => {
      acquired = true;
      return { query: async () => ({ rows: [] }), release: () => undefined };
    },
    end: async () => undefined,
  };
  await assert.rejects(
    () =>
      withGuildTransaction(
        pool,
        { userId: 'not-a-uuid', guildId: 'invalid' },
        async () => undefined,
      ),
    /identity/,
  );
  assert.equal(acquired, false);
});
