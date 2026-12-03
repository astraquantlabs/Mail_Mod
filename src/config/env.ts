export type AppEnvironment = 'development' | 'test' | 'production';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type SameSite = 'lax' | 'strict' | 'none';

export interface AppConfig {
  readonly appEnv: AppEnvironment;
  readonly port: number;
  readonly discordToken: string;
  readonly discordApplicationId: string;
  readonly ownerDiscordId: string;
  readonly ownerGuildId: string;
  readonly applicationChannelId: string;
  readonly commandPrefix: string;
  readonly publicBaseUrl: string;
  readonly allowedOrigins: readonly string[];
  readonly sessionSecret: string;
  readonly csrfSecret: string;
  readonly sessionCookieName: string;
  readonly sessionCookieSecure: boolean;
  readonly sessionCookieSameSite: SameSite;
  readonly supabaseUrl: string;
  readonly supabasePublishableKey: string;
  readonly supabaseDbUrl: string;
  readonly redisUrl: string | undefined;
  readonly codeRunnerUrl: string | undefined;
  readonly codeRunnerApiKey: string | undefined;
  readonly logLevel: LogLevel;
  readonly shutdownTimeoutMs: number;
  readonly httpRequestTimeoutMs: number;
}

export class ConfigValidationError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`Invalid configuration: ${issues.join('; ')}`);
    this.name = 'ConfigValidationError';
    this.issues = issues;
  }
}

const DEFAULT_APPLICATION_CHANNEL_ID = '1574044677399912468';
const SNOWFLAKE_PATTERN = /^\d{17,20}$/;
const PLACEHOLDER_PATTERN = /replace[_ -]?me|replace[_ -]?with|your[_ -]|placeholder/i;

function required(
  env: Readonly<Record<string, string | undefined>>,
  key: string,
  issues: string[],
  preserveWhitespace = false,
): string {
  const value = env[key] ?? '';
  const normalized = preserveWhitespace ? value : value.trim();
  if (normalized.length === 0 || PLACEHOLDER_PATTERN.test(normalized)) {
    issues.push(`${key}: invalid or missing value`);
  }
  return normalized;
}

function integer(
  value: string | undefined,
  fallback: number,
  key: string,
  issues: string[],
  min: number,
  max: number,
): number {
  if (value === undefined || value.trim() === '') return fallback;
  if (!/^\d+$/.test(value.trim())) {
    issues.push(`${key}: invalid or missing value`);
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    issues.push(`${key}: invalid or missing value`);
    return fallback;
  }
  return parsed;
}

function boolean(
  value: string | undefined,
  fallback: boolean,
  key: string,
  issues: string[],
): boolean {
  if (value === undefined || value.trim() === '') return fallback;
  if (value.trim().toLowerCase() === 'true') return true;
  if (value.trim().toLowerCase() === 'false') return false;
  issues.push(`${key}: invalid or missing value`);
  return fallback;
}

function parseURL(
  value: string,
  key: string,
  issues: string[],
  protocols: readonly string[],
  allowCredentials = false,
): URL | undefined {
  try {
    const parsed = new URL(value);
    if (
      !protocols.includes(parsed.protocol) ||
      parsed.hostname.length === 0 ||
      (!allowCredentials && (parsed.username || parsed.password))
    ) {
      throw new Error();
    }
    return parsed;
  } catch {
    issues.push(`${key}: invalid or missing value`);
    return undefined;
  }
}

function parseOrigins(
  value: string,
  appEnv: AppEnvironment,
  port: number,
  issues: string[],
): string[] {
  if (value.trim() === '') {
    if (appEnv === 'production') issues.push('ALLOWED_ORIGINS: invalid or missing value');
    return appEnv === 'production' ? [] : ['http://localhost:' + port];
  }
  const origins: string[] = [];
  for (const raw of value.split(',')) {
    const candidate = raw.trim().replace(/\/$/, '');
    let parsed: URL;
    try {
      parsed = new URL(candidate);
    } catch {
      issues.push('ALLOWED_ORIGINS: invalid or missing value');
      continue;
    }
    const validPath = parsed.pathname === '/' && !parsed.search && !parsed.hash;
    const validProtocol =
      parsed.protocol === 'https:' || (appEnv !== 'production' && parsed.protocol === 'http:');
    if (
      !validPath ||
      !validProtocol ||
      parsed.username ||
      parsed.password ||
      origins.includes(parsed.origin)
    ) {
      issues.push('ALLOWED_ORIGINS: invalid or missing value');
      continue;
    }
    origins.push(parsed.origin);
  }
  return origins;
}

export function loadConfig(env: Readonly<Record<string, string | undefined>>): AppConfig {
  const issues: string[] = [];
  const appEnvRaw = (env.APP_ENV ?? 'development').trim().toLowerCase();
  const appEnv: AppEnvironment =
    appEnvRaw === 'production' || appEnvRaw === 'test' ? appEnvRaw : 'development';
  if (!['development', 'test', 'production'].includes(appEnvRaw)) {
    issues.push('APP_ENV: invalid or missing value');
  }

  const discordToken = required(env, 'DISCORD_TOKEN', issues);
  const discordApplicationId = required(env, 'DISCORD_APPLICATION_ID', issues);
  const ownerDiscordId = required(env, 'OWNER_DISCORD_ID', issues);
  const ownerGuildId = required(env, 'OWNER_GUILD_ID', issues);
  const applicationChannelId = (
    env.APPLICATION_CHANNEL_ID ?? DEFAULT_APPLICATION_CHANNEL_ID
  ).trim();
  const commandPrefix = (env.COMMAND_PREFIX ?? '!').trim();
  const supabaseUrl = required(env, 'SUPABASE_URL', issues);
  const supabasePublishableKey = required(env, 'SUPABASE_PUBLISHABLE_KEY', issues);
  const supabaseDbUrl = required(env, 'SUPABASE_DB_URL', issues);
  const sessionSecret = required(env, 'SESSION_SECRET', issues, true);
  const csrfSecret = required(env, 'CSRF_SECRET', issues, true);
  const sessionCookieName = (env.SESSION_COOKIE_NAME ?? 'programming_bot_session').trim();
  const sessionCookieSecure = boolean(
    env.SESSION_COOKIE_SECURE,
    appEnv === 'production',
    'SESSION_COOKIE_SECURE',
    issues,
  );
  const sameSiteRaw = (env.SESSION_COOKIE_SAME_SITE ?? 'lax').trim().toLowerCase();
  const sessionCookieSameSite: SameSite =
    sameSiteRaw === 'strict' || sameSiteRaw === 'none' ? sameSiteRaw : 'lax';
  if (!['lax', 'strict', 'none'].includes(sameSiteRaw)) {
    issues.push('SESSION_COOKIE_SAME_SITE: invalid or missing value');
  }

  const port = integer(env.PORT, 8080, 'PORT', issues, 1, 65535);
  const shutdownTimeoutMs = integer(
    env.SHUTDOWN_TIMEOUT_MS,
    15000,
    'SHUTDOWN_TIMEOUT_MS',
    issues,
    1000,
    120000,
  );
  const httpRequestTimeoutMs = integer(
    env.HTTP_REQUEST_TIMEOUT_MS,
    20000,
    'HTTP_REQUEST_TIMEOUT_MS',
    issues,
    1000,
    120000,
  );
  const logLevelRaw = (env.LOG_LEVEL ?? 'info').trim().toLowerCase();
  const logLevel: LogLevel = ['debug', 'warn', 'error'].includes(logLevelRaw)
    ? (logLevelRaw as LogLevel)
    : 'info';
  if (!['debug', 'info', 'warn', 'error'].includes(logLevelRaw)) {
    issues.push('LOG_LEVEL: invalid or missing value');
  }

  const redisUrl = (env.REDIS_URL ?? '').trim() || undefined;
  const codeRunnerUrl = (env.CODE_RUNNER_URL ?? '').trim() || undefined;
  const codeRunnerApiKey = (env.CODE_RUNNER_API_KEY ?? '').trim() || undefined;
  const publicBaseUrl = (env.PUBLIC_BASE_URL ?? 'http://localhost:' + port).trim();
  const allowedOrigins = parseOrigins(env.ALLOWED_ORIGINS ?? '', appEnv, port, issues);

  for (const [key, value] of [
    ['DISCORD_APPLICATION_ID', discordApplicationId],
    ['OWNER_DISCORD_ID', ownerDiscordId],
    ['OWNER_GUILD_ID', ownerGuildId],
    ['APPLICATION_CHANNEL_ID', applicationChannelId],
  ] as const) {
    if (!SNOWFLAKE_PATTERN.test(value)) issues.push(`${key}: invalid or missing value`);
  }

  if (commandPrefix.length < 1 || commandPrefix.length > 3 || /\s/.test(commandPrefix)) {
    issues.push('COMMAND_PREFIX: invalid or missing value');
  }
  if (sessionSecret.trim().length < 32) issues.push('SESSION_SECRET: invalid or missing value');
  if (csrfSecret.trim().length < 32 || csrfSecret === sessionSecret) {
    issues.push('CSRF_SECRET: invalid or missing value');
  }
  if (!sessionCookieName || /[;\s]/.test(sessionCookieName)) {
    issues.push('SESSION_COOKIE_NAME: invalid or missing value');
  }
  if (sessionCookieSameSite === 'none' && !sessionCookieSecure) {
    issues.push('SESSION_COOKIE_SECURE: invalid or missing value');
  }

  const supabaseParsed = parseURL(supabaseUrl, 'SUPABASE_URL', issues, ['https:']);
  const publicParsed = parseURL(
    publicBaseUrl,
    'PUBLIC_BASE_URL',
    issues,
    appEnv === 'production' ? ['https:'] : ['https:', 'http:'],
  );
  if (publicParsed && (publicParsed.pathname !== '/' || publicParsed.search || publicParsed.hash)) {
    issues.push('PUBLIC_BASE_URL: invalid or missing value');
  }
  const databaseParsed = parseURL(
    supabaseDbUrl,
    'SUPABASE_DB_URL',
    issues,
    ['postgres:', 'postgresql:'],
    true,
  );
  if (
    databaseParsed &&
    !['require', 'verify-ca', 'verify-full'].includes(
      databaseParsed.searchParams.get('sslmode') ?? '',
    )
  ) {
    issues.push('SUPABASE_DB_URL: invalid or missing value');
  }

  if (redisUrl) {
    const redisParsed = parseURL(redisUrl, 'REDIS_URL', issues, ['redis:', 'rediss:'], true);
    if (appEnv === 'production' && redisParsed?.protocol !== 'rediss:') {
      issues.push('REDIS_URL: invalid or missing value');
    }
  } else if (appEnv === 'production') {
    issues.push('REDIS_URL: invalid or missing value');
  }
  if (codeRunnerUrl) {
    parseURL(
      codeRunnerUrl,
      'CODE_RUNNER_URL',
      issues,
      appEnv === 'production' ? ['https:'] : ['https:', 'http:'],
    );
    if (!codeRunnerApiKey) issues.push('CODE_RUNNER_API_KEY: invalid or missing value');
  }
  if (appEnv === 'production') {
    if (!sessionCookieSecure) issues.push('SESSION_COOKIE_SECURE: invalid or missing value');
    if (allowedOrigins.some((origin) => !origin.startsWith('https://'))) {
      issues.push('ALLOWED_ORIGINS: invalid or missing value');
    }
  }

  if (issues.length > 0) throw new ConfigValidationError([...new Set(issues)]);

  return Object.freeze({
    appEnv,
    port,
    discordToken,
    discordApplicationId,
    ownerDiscordId,
    ownerGuildId,
    applicationChannelId,
    commandPrefix,
    publicBaseUrl: publicParsed!.origin,
    allowedOrigins: Object.freeze(allowedOrigins),
    sessionSecret,
    csrfSecret,
    sessionCookieName,
    sessionCookieSecure,
    sessionCookieSameSite,
    supabaseUrl: supabaseParsed!.origin,
    supabasePublishableKey,
    supabaseDbUrl,
    redisUrl,
    codeRunnerUrl,
    codeRunnerApiKey,
    logLevel,
    shutdownTimeoutMs,
    httpRequestTimeoutMs,
  });
}
