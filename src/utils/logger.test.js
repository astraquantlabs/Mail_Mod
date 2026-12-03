import test from 'node:test';
import assert from 'node:assert/strict';
import { createLogger } from './logger.js';

test('redacts secret fields recursively', () => {
  const lines = [];
  const logger = createLogger({
    level: 'debug',
    destination: { write: (line) => lines.push(line) },
  });
  logger.info(
    { token: 'token-sentinel', nested: { password: 'password-sentinel', ok: true } },
    'request',
  );
  const line = lines.join('');
  assert.equal(line.includes('token-sentinel'), false);
  assert.equal(line.includes('password-sentinel'), false);
  assert.equal(line.includes('ok'), true);
});

test('redacts bearer and URL credentials in messages', () => {
  const lines = [];
  const logger = createLogger({
    level: 'info',
    destination: { write: (line) => lines.push(line) },
  });
  logger.warn('Bearer abc.def https://alice:secret@example.com/path');
  const line = lines.join('');
  assert.equal(line.includes('abc.def'), false);
  assert.equal(line.includes('alice:secret'), false);
});

test('does not serialize raw Error messages', () => {
  const lines = [];
  const logger = createLogger({
    level: 'error',
    destination: { write: (line) => lines.push(line) },
  });
  logger.error({ err: new Error('password=secret-sentinel') }, 'database failure');
  assert.equal(lines.join('').includes('secret-sentinel'), false);
});

test('child loggers preserve safe structured bindings and still redact secrets', () => {
  const lines = [];
  const logger = createLogger({
    level: 'info',
    destination: { write: (line) => lines.push(line) },
  });
  logger.child({ component: 'api', token: 'child-secret' }).info({ route: '/health' }, 'ready');
  const output = lines.join('');
  assert.equal(output.includes('api'), true);
  assert.equal(output.includes('child-secret'), false);
  assert.equal(output.includes('/health'), true);
});
