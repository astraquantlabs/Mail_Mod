import test from 'node:test';
import assert from 'node:assert/strict';
import { PermissionFlagsBits } from 'discord.js';
import { createCommandAuthorizer } from './authorize.js';

const GUILD_ID = '12345678901234567';
const USER_ID = '22345678901234567';
const ROLE_ID = '32345678901234567';

function makeContext(overrides = {}) {
  const member = {
    user: { id: USER_ID },
    guild: { id: GUILD_ID },
    roles: { cache: new Map() },
    permissions: { has: () => false },
  };
  return {
    guildId: GUILD_ID,
    userId: USER_ID,
    guild: { id: GUILD_ID, ownerId: '42345678901234567' },
    member,
    ...overrides,
  };
}

function authorizer({ policy, policyError, memberResolver } = {}) {
  return createCommandAuthorizer({
    policyStore: {
      getGuildPolicy: async () => {
        if (policyError) throw policyError;
        return policy ?? { approved: true, installed: true, staffRoleIds: [] };
      },
    },
    memberResolver: memberResolver ?? (async ({ member }) => member),
  });
}

test('allows ordinary members to use member commands only in approved installed guilds', async () => {
  const authorize = authorizer();
  const result = await authorize({
    command: { name: 'pypi', access: 'member' },
    ...makeContext(),
  });
  assert.deepEqual(result, { allowed: true, reason: 'member' });
});

test('denies access when guild is not approved or bot is not installed', async () => {
  for (const policy of [
    { approved: false, installed: true, staffRoleIds: [] },
    { approved: true, installed: false, staffRoleIds: [] },
  ]) {
    const result = await authorizer({ policy })({
      command: { name: 'pypi', access: 'member' },
      ...makeContext(),
    });
    assert.equal(result.allowed, false);
  }
});

test('allows configured staff roles to use staff commands', async () => {
  const context = makeContext();
  context.member.roles.cache.set(ROLE_ID, { id: ROLE_ID });
  const result = await authorizer({
    policy: { approved: true, installed: true, staffRoleIds: [ROLE_ID] },
  })({ command: { name: 'poll', access: 'staff' }, ...context });
  assert.deepEqual(result, { allowed: true, reason: 'staff_role' });
});

test('allows guild owner and Manage Server members to use staff commands', async () => {
  const owner = makeContext({
    guild: { id: GUILD_ID, ownerId: USER_ID },
  });
  const manager = makeContext();
  manager.member.permissions.has = (permission) => permission === PermissionFlagsBits.ManageGuild;

  const authorize = authorizer();
  assert.equal((await authorize({ command: { access: 'staff' }, ...owner })).allowed, true);
  assert.equal((await authorize({ command: { access: 'staff' }, ...manager })).allowed, true);
});

test('rejects unrecognized manager-level command policies', async () => {
  const result = await authorizer()({
    command: { name: 'dashboard-config', access: 'manager' },
    ...makeContext(),
  });
  assert.deepEqual(result, { allowed: false, reason: 'invalid_command_policy' });
});

test('denies dashboard-only commands even to the guild owner', async () => {
  const context = makeContext({ guild: { id: GUILD_ID, ownerId: USER_ID } });
  const result = await authorizer()({
    command: { name: 'automod-config', access: 'dashboard_only' },
    ...context,
  });
  assert.deepEqual(result, { allowed: false, reason: 'dashboard_only' });
});

test('denies missing command metadata, unknown access levels and invalid guild identities', async () => {
  const authorize = authorizer();
  assert.equal((await authorize({ command: { name: 'x' }, ...makeContext() })).allowed, false);
  assert.equal(
    (await authorize({ command: { access: 'superuser' }, ...makeContext() })).allowed,
    false,
  );
  assert.equal(
    (await authorize({ command: { access: 'member' }, ...makeContext({ guildId: 'invalid' }) }))
      .allowed,
    false,
  );
});

test('fails closed when policy storage or member resolution fails', async () => {
  const command = { name: 'poll', access: 'staff' };
  const context = makeContext();
  assert.equal(
    (await authorizer({ policyError: new Error('database unavailable') })({ command, ...context }))
      .allowed,
    false,
  );
  assert.equal(
    (
      await authorizer({
        memberResolver: async () => {
          throw new Error('Discord unavailable');
        },
      })({
        command,
        ...context,
      })
    ).allowed,
    false,
  );
});

test('does not trust a member object for a different user or guild', async () => {
  const context = makeContext({
    member: {
      user: { id: '99999999999999999' },
      guild: { id: GUILD_ID },
      roles: { cache: new Map() },
      permissions: { has: () => false },
    },
  });
  const result = await authorizer()({
    command: { name: 'pypi', access: 'member' },
    ...context,
  });
  assert.deepEqual(result, { allowed: false, reason: 'member_mismatch' });
});

test('staff roles cannot gain dashboard configuration access', async () => {
  const context = makeContext();
  context.member.roles.cache.set(ROLE_ID, { id: ROLE_ID });
  const result = await authorizer({
    policy: { approved: true, installed: true, staffRoleIds: [ROLE_ID] },
  })({ command: { name: 'staff-settings', access: 'manager' }, ...context });
  assert.deepEqual(result, { allowed: false, reason: 'invalid_command_policy' });
});

test('does not carry staff roles across guild boundaries', async () => {
  const otherGuildId = '52345678901234567';
  const context = makeContext({
    guildId: otherGuildId,
    guild: { id: otherGuildId, ownerId: '42345678901234567' },
  });
  context.member.guild = { id: otherGuildId };
  context.member.roles.cache.set(ROLE_ID, { id: ROLE_ID });

  const authorize = createCommandAuthorizer({
    policyStore: {
      getGuildPolicy: async (guildId) => ({
        approved: true,
        installed: true,
        staffRoleIds: guildId === GUILD_ID ? [ROLE_ID] : [],
      }),
    },
    memberResolver: async ({ member }) => member,
  });
  const result = await authorize({
    command: { name: 'poll', access: 'staff' },
    ...context,
  });
  assert.deepEqual(result, { allowed: false, reason: 'insufficient_permissions' });
});
