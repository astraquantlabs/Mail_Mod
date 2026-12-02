import test from 'node:test';
import assert from 'node:assert/strict';
import { createLogger, type LoggerLevel } from './logger.ts';

test('redacts sensitive keys recursively without changing safe fields', () => {
  const lines: string[] = [];
  const logger = createLogger('debug', (_level: LoggerLevel, line: string) => lines.push(line));
  logger.info('request completed', {
    route: '/healthz',
    token: 'secret-token-value',
    nested: { password: 'db-password', status: 200 },
  });
  const output = lines[0] ?? '';
  assert.equal(output.includes('secret-token-value'), false);
  assert.equal(output.includes('db-password'), false);
  assert.equal(output.includes('/healthz'), true);
  assert.equal(output.includes('200'), true);
  assert.equal(output.includes('[REDACTED]'), true);
});

test('redacts bearer credentials and URL user information in string fields', () => {
  const lines: string[] = [];
  const logger = createLogger('info', (_level, line) => lines.push(line));
  logger.warn('upstream error', {
    detail: 'Bearer abc.def.ghi https://alice:password@example.com/path',
  });
  assert.equal(lines[0]?.includes('abc.def.ghi'), false);
  assert.equal(lines[0]?.includes('alice:password'), false);
  assert.equal(lines[0]?.includes('default:redis-pass'), false);
});

test('does not serialize raw Error messages that may contain credentials', () => {
  const lines: string[] = [];
  const logger = createLogger('error', (_level, line) => lines.push(line));
  logger.error('dependency failed', { error: new Error('connection failed with password=unsafe') });
  assert.equal(lines[0]?.includes('password=unsafe'), false);
  assert.equal(lines[0]?.includes('Error'), true);
});

test('redacts credentials in log messages too', () => {
  const lines: string[] = [];
  const logger = createLogger('error', (_level, line) => lines.push(line));
  logger.error('request failed: Bearer secret-value');
  assert.equal(lines[0]?.includes('secret-value'), false);
});

test('filters entries below the configured minimum level', () => {
  const lines: string[] = [];
  const logger = createLogger('warn', (_level, line) => lines.push(line));
  logger.info('not emitted');
  logger.warn('emitted');
  assert.equal(lines.length, 1);
  assert.equal(lines[0]?.includes('emitted'), true);
});
