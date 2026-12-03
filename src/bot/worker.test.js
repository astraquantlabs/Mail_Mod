import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Events, GatewayIntentBits } from 'discord.js';
import { createBotClient, startBotWorker } from './worker.js';

function createLogger() {
  return { info() {}, warn() {}, error() {}, fatal() {} };
}

class FakeClient extends EventEmitter {
  constructor() {
    super();
    this.ready = false;
    this.destroyed = false;
    this.ws = { shards: new Map([[0, {}]]) };
    this.user = { id: '12345678901234567', tag: 'Bot#0001' };
  }

  async login(token) {
    assert.equal(token, 'test-token');
    this.ready = true;
    this.emit(Events.ClientReady, this);
    return token;
  }

  isReady() {
    return this.ready;
  }

  destroy() {
    this.destroyed = true;
  }
}

test('client requests only the gateway intents needed for guild prefix commands', () => {
  const client = createBotClient();
  const intents = client.options.intents.bitfield;
  assert.equal(intents.has(GatewayIntentBits.Guilds), true);
  assert.equal(intents.has(GatewayIntentBits.GuildMessages), true);
  assert.equal(intents.has(GatewayIntentBits.MessageContent), true);
  client.destroy();
});

test('worker logs in and installs both prefix and interaction event handlers', async () => {
  const client = new FakeClient();
  const result = await startBotWorker({
    config: { discordToken: 'test-token', commandPrefix: '!' },
    logger: createLogger(),
    client,
  });

  assert.equal(result, client);
  assert.equal(client.listenerCount(Events.MessageCreate), 1);
  assert.equal(client.listenerCount(Events.InteractionCreate), 1);
  assert.equal(client.destroyed, false);
});

test('worker destroys the client when login fails', async () => {
  const client = new FakeClient();
  client.login = async () => {
    throw new Error('login rejected');
  };

  await assert.rejects(
    startBotWorker({
      config: { discordToken: 'test-token', commandPrefix: '!' },
      logger: createLogger(),
      client,
    }),
    /login rejected/,
  );
  assert.equal(client.destroyed, true);
});
