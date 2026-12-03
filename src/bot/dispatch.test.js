import test from 'node:test';
import assert from 'node:assert/strict';
import { createCommandRegistry } from './command-registry.js';
import { createCommandDispatcher } from './dispatch.js';

function setup() {
  const registry = createCommandRegistry();
  const calls = [];
  registry.register({
    name: 'echo',
    description: 'Echo input',
    access: 'member',
    execute: async (context) => calls.push(context),
  });
  const dispatcher = createCommandDispatcher({
    registry,
    prefix: '!',
    authorize: async () => true,
    logger: { error() {} },
  });
  return { dispatcher, calls };
}

test('routes prefix and slash invocations to the same command handler', async () => {
  const { dispatcher, calls } = setup();
  await dispatcher.handleMessage({
    content: '!echo hello world',
    author: { bot: false, id: '123' },
    guild: { id: '456' },
    channel: { id: '789' },
  });
  await dispatcher.handleInteraction({
    commandName: 'echo',
    guildId: '456',
    user: { id: '123' },
    channelId: '789',
    isChatInputCommand: () => true,
    options: { data: [{ name: 'input', value: 'hello world' }] },
    reply: async () => {},
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].args.join(' '), 'hello world');
  assert.equal(calls[1].args.join(' '), 'hello world');
  assert.equal(calls[1].rawArgs, 'hello world');
});

test('reads slash input from Discord interaction option data when getString is unavailable', async () => {
  const { dispatcher, calls } = setup();
  await dispatcher.handleInteraction({
    commandName: 'echo',
    guildId: '456',
    user: { id: '123' },
    channelId: '789',
    isChatInputCommand: () => true,
    options: { data: [{ name: 'input', type: 3, value: 'from option data' }] },
  });
  assert.equal(calls[0].rawArgs, 'from option data');
  assert.deepEqual(calls[0].args, ['from', 'option', 'data']);
});

test('denies commands when authorization fails', async () => {
  const registry = createCommandRegistry();
  let invoked = false;
  registry.register({
    name: 'restricted',
    description: 'Restricted',
    access: 'member',
    execute: async () => {
      invoked = true;
    },
  });
  const dispatcher = createCommandDispatcher({
    registry,
    prefix: '!',
    authorize: async () => false,
    logger: { error() {} },
  });
  await dispatcher.handleMessage({
    content: '!restricted',
    author: { bot: false, id: '123' },
    guild: { id: '456' },
    channel: { id: '789' },
    reply: async () => {},
  });
  assert.equal(invoked, false);
});

test('requires an explicit authorization function', () => {
  assert.throws(
    () =>
      createCommandDispatcher({
        registry: createCommandRegistry(),
        prefix: '!',
        logger: { error() {} },
      }),
    /authorization/,
  );
});

test('passes the authoritative Discord guild and member context to authorization', async () => {
  const registry = createCommandRegistry();
  registry.register({
    name: 'staff-action',
    description: 'Staff action',
    access: 'staff',
    execute: async () => {},
  });
  let authorizationContext;
  const dispatcher = createCommandDispatcher({
    registry,
    prefix: '!',
    authorize: async (context) => {
      authorizationContext = context;
      return { allowed: true, reason: 'staff_role' };
    },
    logger: { error() {} },
  });
  const guild = { id: '456' };
  const member = { user: { id: '123' } };
  await dispatcher.handleMessage({
    content: '!staff-action',
    author: { bot: false, id: '123' },
    guild,
    member,
    channel: { id: '789' },
  });
  assert.equal(authorizationContext.guild, guild);
  assert.equal(authorizationContext.member, member);
  assert.equal(authorizationContext.guildId, guild.id);
});

test('fails closed when the authorization service throws', async () => {
  const registry = createCommandRegistry();
  let invoked = false;
  let logged = false;
  registry.register({
    name: 'sensitive',
    description: 'Sensitive operation',
    access: 'staff',
    execute: async () => {
      invoked = true;
    },
  });
  const dispatcher = createCommandDispatcher({
    registry,
    prefix: '!',
    authorize: async () => {
      throw new Error('authorization database unavailable');
    },
    logger: {
      error: () => {
        logged = true;
      },
    },
  });
  const handled = await dispatcher.handleMessage({
    content: '!sensitive',
    author: { bot: false, id: '123' },
    guild: { id: '456' },
    channel: { id: '789' },
  });
  assert.equal(handled, false);
  assert.equal(invoked, false);
  assert.equal(logged, true);
});

test('does not accept truthy non-boolean authorization decisions', async () => {
  const registry = createCommandRegistry();
  let invoked = false;
  registry.register({
    name: 'sensitive',
    description: 'Sensitive operation',
    access: 'staff',
    execute: async () => {
      invoked = true;
    },
  });
  const dispatcher = createCommandDispatcher({
    registry,
    prefix: '!',
    authorize: async () => ({ allowed: 'yes' }),
    logger: { error() {} },
  });
  const handled = await dispatcher.handleMessage({
    content: '!sensitive',
    author: { bot: false, id: '123' },
    guild: { id: '456' },
    channel: { id: '789' },
  });
  assert.equal(handled, false);
  assert.equal(invoked, false);
});
