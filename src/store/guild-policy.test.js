import test from 'node:test';
import assert from 'node:assert/strict';
import { createGuildPolicyStore } from './guild-policy.js';

test('loads approval, installation and configured staff role IDs for one guild', async () => {
  let query;
  const store = createGuildPolicyStore({
    query: async (...args) => {
      query = args;
      return {
        rows: [
          {
            approved: true,
            installed: true,
            staff_role_ids: ['12345678901234567'],
          },
        ],
      };
    },
  });
  const result = await store.getGuildPolicy('22345678901234567');
  assert.deepEqual(result, {
    approved: true,
    installed: true,
    staffRoleIds: ['12345678901234567'],
  });
  assert.equal(query[1][0], '22345678901234567');
  assert.match(query[0], /bot_guilds/);
  assert.match(query[0], /guild_settings/);
});

test('returns a denied policy when guild is absent', async () => {
  const store = createGuildPolicyStore({
    query: async () => ({ rows: [] }),
  });
  assert.deepEqual(await store.getGuildPolicy('22345678901234567'), {
    approved: false,
    installed: false,
    staffRoleIds: [],
  });
});

test('rejects invalid guild IDs before querying', async () => {
  let queried = false;
  const store = createGuildPolicyStore({
    query: async () => {
      queried = true;
      return { rows: [] };
    },
  });
  await assert.rejects(() => store.getGuildPolicy('bad-id'), /guild ID/);
  assert.equal(queried, false);
});

test('fails closed on malformed staff role settings', async () => {
  const store = createGuildPolicyStore({
    query: async () => ({
      rows: [{ approved: true, installed: true, staff_role_ids: ['not-a-snowflake'] }],
    }),
  });
  await assert.rejects(() => store.getGuildPolicy('22345678901234567'), /staff role/);
});

test('propagates database errors rather than granting fallback access', async () => {
  const store = createGuildPolicyStore({
    query: async () => {
      throw new Error('database unavailable');
    },
  });
  await assert.rejects(() => store.getGuildPolicy('22345678901234567'), /database unavailable/);
});
