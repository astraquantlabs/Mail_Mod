import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createShardManager } from './shard-manager.js';

test('creates process-based shards with the configured shard count and token', () => {
  const manager = new EventEmitter();
  const logs = [];
  let received;
  const result = createShardManager({
    config: { discordToken: 'test-token', shardCount: 4 },
    logger: {
      info: (...args) => logs.push(['info', ...args]),
      warn: (...args) => logs.push(['warn', ...args]),
      error: (...args) => logs.push(['error', ...args]),
    },
    managerFactory: (file, options) => {
      received = { file, options };
      return manager;
    },
  });

  assert.equal(result, manager);
  assert.equal(received.options.token, 'test-token');
  assert.equal(received.options.totalShards, 4);
  assert.equal(received.options.mode, 'process');
  assert.equal(received.options.respawn, true);
  assert.equal(received.file.pathname.endsWith('/src/bot/worker.js'), true);
});

test('records shard process lifecycle events', () => {
  const manager = new EventEmitter();
  const logs = [];
  createShardManager({
    config: { discordToken: 'test-token', shardCount: 1 },
    logger: {
      info: (...args) => logs.push(['info', ...args]),
      warn: (...args) => logs.push(['warn', ...args]),
      error: (...args) => logs.push(['error', ...args]),
    },
    managerFactory: () => manager,
  });

  const shard = new EventEmitter();
  shard.id = 2;
  manager.emit('shardCreate', shard);
  shard.emit('ready');
  shard.emit('death', { code: 1 });
  shard.emit('error', new Error('child failed'));

  assert.equal(logs.length, 4);
  assert.equal(logs[0][0], 'info');
  assert.equal(logs[1][0], 'info');
  assert.equal(logs[2][0], 'warn');
  assert.equal(logs[3][0], 'error');
});
