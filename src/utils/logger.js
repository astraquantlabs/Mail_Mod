import process from 'node:process';
import pino from 'pino';

const SECRET_KEY = /(token|secret|password|authorization|cookie|api[_-]?key)/i;
const BEARER = /\bBearer\s+[^\s,;]+/gi;
const URL_CREDENTIALS = /([a-z][a-z0-9+.-]*:\/\/)[^/@\s]+:[^/@\s]+@/gi;

function scrubString(value) {
  return value.replace(BEARER, 'Bearer [REDACTED]').replace(URL_CREDENTIALS, '$1[REDACTED]@');
}

function scrub(value, key = '', depth = 0) {
  if (SECRET_KEY.test(key)) return '[REDACTED]';
  if (depth > 6) return '[TRUNCATED]';
  if (typeof value === 'string') return scrubString(value);
  if (value instanceof Error) return { type: value.name };
  if (Array.isArray(value)) return value.slice(0, 100).map((item) => scrub(item, '', depth + 1));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .slice(0, 100)
        .map(([childKey, childValue]) => [childKey, scrub(childValue, childKey, depth + 1)]),
    );
  }
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'function' || typeof value === 'symbol') return '[' + typeof value + ']';
  return value;
}

export function createLogger({ level = 'info', destination = process.stdout, bindings = {} } = {}) {
  const base = pino(
    {
      level,
      timestamp: pino.stdTimeFunctions.isoTime,
      base: { service: 'program-bot', ...scrub(bindings) },
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'headers.authorization',
          'headers.cookie',
          '*.token',
          '*.secret',
          '*.password',
          '*.apiKey',
        ],
        censor: '[REDACTED]',
      },
      serializers: {
        err: (error) => ({ type: error?.name ?? 'Error' }),
      },
    },
    destination,
  );

  const wrap =
    (method) =>
    (...args) =>
      base[method](...args.map((value) => scrub(value)));
  return Object.freeze({
    fatal: wrap('fatal'),
    error: wrap('error'),
    warn: wrap('warn'),
    info: wrap('info'),
    debug: wrap('debug'),
    trace: wrap('trace'),
    child: (childBindings) =>
      createLogger({
        level,
        destination,
        bindings: { ...bindings, ...scrub(childBindings) },
      }),
  });
}
