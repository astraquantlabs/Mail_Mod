import test from 'node:test';
import assert from 'node:assert/strict';
import { ConfigValidationError, loadConfig } from './env.ts';

const validEnv = (
  overrides: Record<string, string> = {},
): Readonly<Record<string, string | undefined>> => ({
  APP_ENV: 'development',
  DISCORD_TOKEN: 'not-a-real-discord-token',
  DISCORD_APPLICATION_ID: '12345678901234567',
  OWNER_DISCORD_ID: '12345678901234568',
  OWNER_GUILD_ID: '12345678901234569',
  APPLICATION_CHANNEL_ID: '12345678901234570',
  SUPABASE_URL: 'https://project.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
  SUPABASE_DB_URL: 'postgresql://test:fake-password@127.0.0.1:5432/postgres?sslmode=require',
  SESSION_SECRET: 'a'.repeat(48),
  CSRF_SECRET: 'b'.repeat(48),
  REDIS_URL: 'redis://127.0.0.1:6379',
  PORT: '8080',
  ...overrides,
});

test('loads valid development settings and applies safe defaults', () => {
  const config = loadConfig(validEnv());
  assert.equal(config.appEnv, 'development');
  assert.equal(config.port, 8080);
  assert.equal(config.commandPrefix, '!');
  assert.equal(config.sessionCookieSecure, false);
  assert.equal(config.sessionCookieSameSite, 'lax');
  assert.equal(config.redisUrl, 'redis://127.0.0.1:6379');
});

test('rejects missing required environment variables', () => {
  assert.throws(() => loadConfig(validEnv({ DISCORD_TOKEN: '' })), ConfigValidationError);
  assert.throws(() => loadConfig(validEnv({ SUPABASE_DB_URL: '' })), /SUPABASE_DB_URL/);
});

test('rejects malformed Discord snowflakes', () => {
  assert.throws(() => loadConfig(validEnv({ OWNER_DISCORD_ID: 'owner' })), /OWNER_DISCORD_ID/);
});

test('rejects non-HTTPS Supabase project URLs', () => {
  assert.throws(
    () => loadConfig(validEnv({ SUPABASE_URL: 'http://project.supabase.co' })),
    /SUPABASE_URL/,
  );
});

test('requires SSL mode for PostgreSQL connections', () => {
  assert.throws(
    () =>
      loadConfig(
        validEnv({
          SUPABASE_DB_URL: 'postgresql://test:fake@127.0.0.1:5432/postgres?sslmode=disable',
        }),
      ),
    /SUPABASE_DB_URL/,
  );
});

test('requires TLS Redis in production', () => {
  assert.throws(
    () =>
      loadConfig(
        validEnv({
          APP_ENV: 'production',
          REDIS_URL: 'redis://redis.example:6379',
          PUBLIC_BASE_URL: 'https://dashboard.example.com',
          ALLOWED_ORIGINS: 'https://dashboard.example.com',
          SESSION_COOKIE_SECURE: 'true',
        }),
      ),
    /REDIS_URL/,
  );
});

test('requires production HTTPS origins and secure cookies', () => {
  assert.throws(
    () =>
      loadConfig(
        validEnv({
          APP_ENV: 'production',
          REDIS_URL: 'rediss://redis.example:6379',
          PUBLIC_BASE_URL: 'https://dashboard.example.com',
          ALLOWED_ORIGINS: 'http://dashboard.example.com',
          SESSION_COOKIE_SECURE: 'false',
        }),
      ),
    /ALLOWED_ORIGINS|SESSION_COOKIE_SECURE/,
  );
});

test('rejects weak or reused session and CSRF secrets', () => {
  assert.throws(() => loadConfig(validEnv({ SESSION_SECRET: 'short' })), /SESSION_SECRET/);
  assert.throws(() => loadConfig(validEnv({ CSRF_SECRET: 'a'.repeat(48) })), /CSRF_SECRET/);
});

test('rejects an invalid port', () => {
  assert.throws(() => loadConfig(validEnv({ PORT: '70000' })), /PORT/);
});

test('requires a runner API key whenever a runner URL is configured', () => {
  assert.throws(
    () => loadConfig(validEnv({ CODE_RUNNER_URL: 'https://runner.example.com' })),
    /CODE_RUNNER_API_KEY/,
  );
});

test('never includes secret values in validation errors', () => {
  const secret = 'short-secret-sentinel';
  assert.throws(
    () => loadConfig(validEnv({ SESSION_SECRET: secret })),
    (error: unknown) => {
      assert.ok(error instanceof ConfigValidationError);
      assert.equal(String(error).includes(secret), false);
      return true;
    },
  );
});

test('rejects whitespace-only session secrets', () => {
  assert.throws(() => loadConfig(validEnv({ SESSION_SECRET: ' '.repeat(48) })), /SESSION_SECRET/);
});

test('rejects SameSite=None without Secure cookies', () => {
  assert.throws(
    () => loadConfig(validEnv({ SESSION_COOKIE_SAME_SITE: 'none' })),
    /SESSION_COOKIE_SECURE/,
  );
});

test('rejects invalid environment names instead of falling back silently', () => {
  assert.throws(() => loadConfig(validEnv({ APP_ENV: 'prod' })), /APP_ENV/);
});

test('derives development dashboard origin from the configured port', () => {
  const config = loadConfig(validEnv({ PORT: '9090' }));
  assert.equal(config.publicBaseUrl, 'http://localhost:9090');
  assert.deepEqual(config.allowedOrigins, ['http://localhost:9090']);
});

test('accepts credential-bearing TLS Redis URLs used by managed providers', () => {
  const config = loadConfig(
    validEnv({ REDIS_URL: 'rediss://default:fake-password@cache.example.com:6379' }),
  );
  assert.equal(config.redisUrl, 'rediss://default:fake-password@cache.example.com:6379');
});
