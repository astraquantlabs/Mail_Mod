import test from 'node:test';
import assert from 'node:assert/strict';
import { createCommandRegistry } from './command-registry.js';

test('registers a command with normalized aliases', () => {
  const registry = createCommandRegistry();
  const handler = async () => {};
  registry.register({
    name: 'Ping',
    aliases: ['P'],
    description: 'Ping command',
    access: 'member',
    execute: handler,
  });
  assert.equal(registry.get('ping').execute, handler);
  assert.equal(registry.get('p').name, 'ping');
  assert.deepEqual(
    registry.list().map((command) => command.name),
    ['ping'],
  );
});

test('rejects duplicate command names and alias collisions', () => {
  const registry = createCommandRegistry();
  const command = { name: 'ping', description: 'Ping', access: 'member', execute: async () => {} };
  registry.register(command);
  assert.throws(() => registry.register(command), /already registered/);
  assert.throws(
    () => registry.register({ ...command, name: 'pong', aliases: ['ping'] }),
    /already registered/,
  );
});

test('rejects malformed command definitions', () => {
  const registry = createCommandRegistry();
  assert.throws(
    () => registry.register({ name: 'bad name', description: 'Bad', execute: async () => {} }),
    /name/,
  );
  assert.throws(
    () => registry.register({ name: 'missing-handler', description: 'Bad', access: 'member' }),
    /execute/,
  );
});

test('requires explicit valid access metadata', () => {
  const registry = createCommandRegistry();
  const execute = async () => {};
  assert.throws(
    () => registry.register({ name: 'missing-access', description: 'Missing', execute }),
    /access/,
  );
  assert.throws(
    () =>
      registry.register({
        name: 'invalid-access',
        description: 'Invalid',
        access: 'admin',
        execute,
      }),
    /access/,
  );
  assert.equal(
    registry.register({ name: 'valid-access', description: 'Valid', access: 'member', execute })
      .access,
    'member',
  );
});
