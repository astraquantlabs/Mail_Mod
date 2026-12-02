export type LoggerLevel = 'debug' | 'info' | 'warn' | 'error';
export type LogFields = Readonly<Record<string, unknown>>;
export type LogSink = (level: LoggerLevel, line: string) => void;

export interface Logger {
  debug(message: string, fields?: LogFields): void;
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
}

const SECRET_FIELD_PATTERN = /(token|secret|password|authorization|cookie|api[_-]?key)/i;
const BEARER_PATTERN = /\bBearer\s+[^\s,;]+/gi;
const URL_CREDENTIAL_PATTERN = /([a-z][a-z0-9+.-]*:\/\/)[^/@\s]+:[^/@\s]+@/gi;
const LEVEL_WEIGHT: Record<LoggerLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

function sanitize(value: unknown, key = '', depth = 0): unknown {
  if (SECRET_FIELD_PATTERN.test(key)) return '[REDACTED]';
  if (depth > 5) return '[TRUNCATED]';
  if (typeof value === 'string') {
    return value
      .replace(BEARER_PATTERN, 'Bearer [REDACTED]')
      .replace(URL_CREDENTIAL_PATTERN, '$1[REDACTED]@');
  }
  if (value instanceof Error) return { name: value.name };
  if (Array.isArray(value)) return value.slice(0, 100).map((item) => sanitize(item, '', depth + 1));
  if (value !== null && typeof value === 'object') {
    const output: Record<string, unknown> = {};
    for (const [childKey, childValue] of Object.entries(value)) {
      output[childKey] = sanitize(childValue, childKey, depth + 1);
    }
    return output;
  }
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'function' || typeof value === 'symbol') return `[${typeof value}]`;
  return value;
}

export function createLogger(minimumLevel: LoggerLevel = 'info', sink?: LogSink): Logger {
  const write: LogSink = sink ?? ((level, line) => console[level](line));
  const log = (level: LoggerLevel, message: string, fields: LogFields = {}): void => {
    if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[minimumLevel]) return;
    const safeFields = sanitize(fields) as Record<string, unknown>;
    const safeMessage = sanitize(message) as string;
    const line = JSON.stringify({
      ...safeFields,
      timestamp: new Date().toISOString(),
      level,
      message: safeMessage,
    });
    write(level, line);
  };

  return Object.freeze({
    debug: (message: string, fields?: LogFields) => log('debug', message, fields),
    info: (message: string, fields?: LogFields) => log('info', message, fields),
    warn: (message: string, fields?: LogFields) => log('warn', message, fields),
    error: (message: string, fields?: LogFields) => log('error', message, fields),
  });
}
