import test from 'node:test';
import assert from 'node:assert/strict';
import { PermissionFlagsBits } from 'discord.js';
import { createDashboardAuthorizer } from './dashboard-authorize.js';

const GUILD_ID = '12345678901234567';
const USER_ID = '22345678901234567';
const ROLE_ID = '32345678901234567';

function context(overrides = {}) {
  return {
    guildId: GUILD_ID,
    userId: USER_ID,
    guild: { id: GUILD_ID, ownerId: '42345678901234567' },
    member: {
      user: { id: USER_ID },
      guild: { id: GUILD_ID },
      roles: { cache: new Map() },
      permissions: { has: () => false },
    },
    ...overrides,
  };
}

function createAuthorizer({ policy, error, resolver } = {}) {
  return createDashboardAuthorizer({
    policyStore: {
      getGuildPolicy: async () => {
        if (error) throw error;
        return policy ?? { approved: true, installed: true, staffRoleIds: [] };
      },
    },
    memberResolver: resolver ?? (async ({ member }) => member),
  });
}

test('allows only the selected guild owner to configure the dashboard', async () => {
  const input = context({ guild: { id: GUILD_ID, ownerId: USER_ID } });
  assert.deepEqual(await createAuthorizer()(input), { allowed: true, reason: 'guild_owner' });
});

test('allows a verified Manage Server member to configure the dashboard', async () => {
  const input = context();
  input.member.permissions.has = (permission) => permission === PermissionFlagsBits.ManageGuild;
  assert.deepEqual(await createAuthorizer()(input), { allowed: true, reason: 'manage_guild' });
});

test('does not grant dashboard access to staff roles alone', async () => {
  const input = context();
  input.member.roles.cache.set(ROLE_ID, { id: ROLE_ID });
  const result = await createAuthorizer({
    policy: { approved: true, installed: true, staffRoleIds: [ROLE_ID] },
  })(input);
  assert.deepEqual(result, { allowed: false, reason: 'insufficient_permissions' });
});

test('denies dashboard access when guild is not approved or installed', async () => {
  for (const policy of [
    { approved: false, installed: true, staffRoleIds: [] },
    { approved: true, installed: false, staffRoleIds: [] },
  ]) {
    assert.equal((await createAuthorizer({ policy })(context())).allowed, false);
  }
});

test('denies forged guild, user and member identities', async () => {
  const input = context({
    guild: { id: '52345678901234567', ownerId: USER_ID },
  });
  assert.deepEqual(await createAuthorizer()(input), {
    allowed: false,
    reason: 'invalid_guild_context',
  });

  const mismatched = context({
    member: {
      user: { id: '99999999999999999' },
      guild: { id: GUILD_ID },
      roles: { cache: new Map() },
      permissions: { has: () => true },
    },
  });
  assert.deepEqual(await createAuthorizer()(mismatched), {
    allowed: false,
    reason: 'member_mismatch',
  });
});

test('fails closed when policy or member lookup is unavailable', async () => {
  assert.deepEqual(
    await createAuthorizer({ error: new Error('database unavailable') })(context()),
    { allowed: false, reason: 'authorization_unavailable' },
  );
  assert.deepEqual(
    await createAuthorizer({ resolver: async () => null })(context()),
    { allowed: false, reason: 'member_mismatch' },
  );
});

test('rejects malformed policy records', async () => {
  assert.deepEqual(
    await createAuthorizer({
      policy: { approved: true, installed: true, staffRoleIds: ['bad-role'] },
    })(context()),
    { allowed: false, reason: 'authorization_unavailable' },
  );
});
