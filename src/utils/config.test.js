import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig, ConfigError } from './config.js';

const validEnv = (overrides = {}) => ({
  NODE_ENV: 'development',
  PORT: '8080',
  DISCORD_TOKEN: 'fake-token-for-tests',
  DISCORD_CLIENT_ID: '12345678901234567',
  DISCORD_CLIENT_SECRET: 'fake-client-secret',
  DISCORD_CALLBACK_URL: 'http://localhost:8080/auth/discord/callback',
  SESSION_SECRET: 's'.repeat(64),
  DATABASE_URL: 'postgresql://bot:fake@localhost:5432/program_bot?sslmode=require',
  REDIS_URL: 'redis://localhost:6379',
  OWNER_IDS: '12345678901234568',
  ...overrides,
});

test('loads valid development configuration with safe defaults', () => {
  const config = loadConfig(validEnv());
  assert.equal(config.nodeEnv, 'development');
  assert.equal(config.port, 8080);
  assert.equal(config.commandPrefix, '!');
  assert.equal(config.redisUrl, 'redis://localhost:6379');
  assert.deepEqual(config.ownerIds, ['12345678901234568']);
});

test('rejects missing required values without echoing secrets', () => {
  const env = validEnv({ DISCORD_TOKEN: '' });
  assert.throws(
    () => loadConfig(env),
    (error) => {
      assert.ok(error instanceof ConfigError);
      assert.equal(error.message.includes('fake-client-secret'), false);
      assert.equal(error.message.includes('fake-token-for-tests'), false);
      return true;
    },
  );
});

test('rejects malformed Discord snowflakes', () => {
  assert.throws(
    () => loadConfig(validEnv({ DISCORD_CLIENT_ID: 'not-an-id' })),
    /DISCORD_CLIENT_ID/,
  );
});

test('requires HTTPS callback and dashboard URLs in production', () => {
  assert.throws(
    () =>
      loadConfig(
        validEnv({
          NODE_ENV: 'production',
          DISCORD_CALLBACK_URL: 'http://dashboard.example/auth/callback',
          DASHBOARD_URL: 'http://dashboard.example',
          SESSION_SECURE: 'true',
          REDIS_URL: 'rediss://cache.example:6379',
        }),
      ),
    /HTTPS/,
  );
});

test('requires TLS PostgreSQL and Redis in production', () => {
  assert.throws(
    () =>
      loadConfig(
        validEnv({
          NODE_ENV: 'production',
          DISCORD_CALLBACK_URL: 'https://dashboard.example/auth/callback',
          DASHBOARD_URL: 'https://dashboard.example',
          SESSION_SECURE: 'true',
          DATABASE_URL: 'postgresql://bot:fake@db.example:5432/app?sslmode=disable',
          REDIS_URL: 'redis://cache.example:6379',
        }),
      ),
    /DATABASE_URL|REDIS_URL/,
  );
});

test('rejects weak session secrets and invalid ports', () => {
  assert.throws(() => loadConfig(validEnv({ SESSION_SECRET: 'weak' })), /SESSION_SECRET/);
  assert.throws(() => loadConfig(validEnv({ PORT: '70000' })), /PORT/);
});

test('normalizes owner IDs and rejects duplicate entries', () => {
  assert.throws(
    () =>
      loadConfig(
        validEnv({
          OWNER_IDS: '12345678901234568,12345678901234568',
        }),
      ),
    /OWNER_IDS/,
  );
});
