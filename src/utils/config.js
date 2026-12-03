import 'dotenv/config';
import process from 'node:process';
import { URL } from 'node:url';
import { z } from 'zod';

const SNOWFLAKE = /^\d{17,20}$/;
const URL_SCHEMES = {
  http: ['http:', 'https:'],
  https: ['https:'],
  postgres: ['postgres:', 'postgresql:'],
  redis: ['redis:', 'rediss:'],
};

export class ConfigError extends Error {
  constructor(issues) {
    super(`Invalid environment configuration: ${issues.join('; ')}`);
    this.name = 'ConfigError';
    this.issues = Object.freeze([...issues]);
  }
}

function urlWithSchemes(value, schemes) {
  try {
    const parsed = new URL(value);
    return schemes.includes(parsed.protocol) && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(8080),
    DISCORD_TOKEN: z.string().trim().min(1),
    DISCORD_CLIENT_ID: z.string().regex(SNOWFLAKE),
    DISCORD_CLIENT_SECRET: z.string().trim().min(1),
    DISCORD_CALLBACK_URL: z.string().url(),
    DASHBOARD_URL: z.string().url().optional(),
    SESSION_SECRET: z.string().min(32),
    SESSION_SECURE: z.enum(['true', 'false']).optional(),
    DATABASE_URL: z.string().min(1),
    REDIS_URL: z.string().min(1),
    OWNER_IDS: z.string().default(''),
    COMMAND_PREFIX: z.string().min(1).max(3).default('!'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    SHARD_COUNT: z.coerce.number().int().min(1).max(1000).default(1),
    TRUST_PROXY: z.enum(['true', 'false']).default('false'),
  })
  .passthrough();

export function loadConfig(source = process.env) {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => issue.path.join('.') || 'environment');
    throw new ConfigError([...new Set(issues)]);
  }

  const value = parsed.data;
  const issues = [];
  const production = value.NODE_ENV === 'production';
  const dashboardUrl = value.DASHBOARD_URL ?? `http://localhost:${value.PORT}`;
  const callbackSchemes = production ? URL_SCHEMES.https : URL_SCHEMES.http;
  const dashboardSchemes = production ? URL_SCHEMES.https : URL_SCHEMES.http;

  if (!urlWithSchemes(value.DISCORD_CALLBACK_URL, callbackSchemes)) {
    issues.push('DISCORD_CALLBACK_URL must use HTTPS in production');
  }
  if (!urlWithSchemes(dashboardUrl, dashboardSchemes)) {
    issues.push('DASHBOARD_URL must use HTTPS in production');
  }
  if (!urlWithSchemes(value.DATABASE_URL, URL_SCHEMES.postgres)) {
    issues.push('DATABASE_URL must be a PostgreSQL URL');
  } else {
    const databaseUrl = new URL(value.DATABASE_URL);
    if (
      !['require', 'verify-ca', 'verify-full'].includes(
        databaseUrl.searchParams.get('sslmode') ?? '',
      )
    ) {
      issues.push('DATABASE_URL must specify sslmode=require or stronger');
    }
  }
  if (!urlWithSchemes(value.REDIS_URL, URL_SCHEMES.redis)) {
    issues.push('REDIS_URL must use redis:// or rediss://');
  } else if (production && new URL(value.REDIS_URL).protocol !== 'rediss:') {
    issues.push('REDIS_URL must use TLS (rediss://) in production');
  }
  if (production && value.SESSION_SECURE !== 'true') {
    issues.push('SESSION_SECURE must be true in production');
  }
  if (/[\s]/u.test(value.COMMAND_PREFIX)) {
    issues.push('COMMAND_PREFIX must not contain whitespace');
  }

  const ownerIds = value.OWNER_IDS.split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  if (ownerIds.some((id) => !SNOWFLAKE.test(id)) || new Set(ownerIds).size !== ownerIds.length) {
    issues.push('OWNER_IDS must contain unique Discord snowflakes');
  }
  if (issues.length) throw new ConfigError(issues);

  return Object.freeze({
    nodeEnv: value.NODE_ENV,
    port: value.PORT,
    discordToken: value.DISCORD_TOKEN,
    discordClientId: value.DISCORD_CLIENT_ID,
    discordClientSecret: value.DISCORD_CLIENT_SECRET,
    discordCallbackUrl: new URL(value.DISCORD_CALLBACK_URL).toString(),
    dashboardUrl: new URL(dashboardUrl).origin,
    sessionSecret: value.SESSION_SECRET,
    sessionSecure: production || value.SESSION_SECURE === 'true',
    databaseUrl: value.DATABASE_URL,
    redisUrl: value.REDIS_URL,
    ownerIds: Object.freeze(ownerIds),
    commandPrefix: value.COMMAND_PREFIX,
    logLevel: value.LOG_LEVEL,
    shardCount: value.SHARD_COUNT,
    trustProxy: value.TRUST_PROXY === 'true',
  });
}
