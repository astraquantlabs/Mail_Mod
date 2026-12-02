import { describe, expect, it } from 'vitest';
import { ConfigValidationError, loadConfig } from './env.js';

const validEnv = (overrides: Record<string, string> = {}): NodeJS.ProcessEnv => ({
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

describe('loadConfig', () => {
  it('loads valid development settings and applies safe defaults', () => {
    const config = loadConfig(validEnv());

    expect(config.appEnv).toBe('development');
    expect(config.port).toBe(8080);
    expect(config.commandPrefix).toBe('!');
    expect(config.sessionCookieSecure).toBe(false);
    expect(config.sessionCookieSameSite).toBe('lax');
    expect(config.redisUrl).toBe('redis://127.0.0.1:6379');
  });

  it('rejects missing required environment variables', () => {
    expect(() => loadConfig(validEnv({ DISCORD_TOKEN: '' }))).toThrow(ConfigValidationError);
    expect(() => loadConfig(validEnv({ SUPABASE_DB_URL: '' }))).toThrow(/SUPABASE_DB_URL/);
  });

  it('rejects malformed Discord snowflakes', () => {
    expect(() => loadConfig(validEnv({ OWNER_DISCORD_ID: 'owner' }))).toThrow(/OWNER_DISCORD_ID/);
  });

  it('rejects non-HTTPS Supabase project URLs', () => {
    expect(() => loadConfig(validEnv({ SUPABASE_URL: 'http://project.supabase.co' }))).toThrow(/SUPABASE_URL/);
  });

  it('requires SSL mode for PostgreSQL connections', () => {
    expect(() => loadConfig(validEnv({
      SUPABASE_DB_URL: 'postgresql://test:fake@127.0.0.1:5432/postgres?sslmode=disable',
    }))).toThrow(/SUPABASE_DB_URL/);
  });

  it('requires TLS Redis in production', () => {
    expect(() => loadConfig(validEnv({
      APP_ENV: 'production',
      REDIS_URL: 'redis://redis.example:6379',
      PUBLIC_BASE_URL: 'https://dashboard.example.com',
      ALLOWED_ORIGINS: 'https://dashboard.example.com',
      SESSION_COOKIE_SECURE: 'true',
    }))).toThrow(/REDIS_URL/);
  });

  it('requires production HTTPS origins and secure cookies', () => {
    const base = {
      APP_ENV: 'production',
      REDIS_URL: 'rediss://redis.example:6379',
      PUBLIC_BASE_URL: 'https://dashboard.example.com',
      ALLOWED_ORIGINS: 'http://dashboard.example.com',
      SESSION_COOKIE_SECURE: 'false',
    };
    expect(() => loadConfig(validEnv(base))).toThrow(/ALLOWED_ORIGINS|SESSION_COOKIE_SECURE/);
  });

  it('rejects weak or reused session and CSRF secrets', () => {
    expect(() => loadConfig(validEnv({ SESSION_SECRET: 'short' }))).toThrow(/SESSION_SECRET/);
    expect(() => loadConfig(validEnv({ CSRF_SECRET: 'a'.repeat(48) }))).toThrow(/CSRF_SECRET/);
  });

  it('rejects an invalid port', () => {
    expect(() => loadConfig(validEnv({ PORT: '70000' }))).toThrow(/PORT/);
  });

  it('requires a runner API key whenever a runner URL is configured', () => {
    expect(() => loadConfig(validEnv({ CODE_RUNNER_URL: 'https://runner.example.com' }))).toThrow(/CODE_RUNNER_API_KEY/);
  });

  it('never includes secret values in validation errors', () => {
    const secret = 'do-not-print-this-secret-value-1234567890';
    try {
      loadConfig(validEnv({ SESSION_SECRET: secret }));
      throw new Error('Expected configuration validation to fail');
    } catch (error) {
      expect(String(error)).not.toContain(secret);
    }
  });
});
