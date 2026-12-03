import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePrefixMessage } from './parse-prefix.js';

test('parses prefix, command and arguments without mutating input', () => {
  const message = { content: '!ghrepo OpenAI/Node', author: { bot: false }, guild: { id: '456' } };
  assert.deepEqual(parsePrefixMessage(message, '!'), {
    name: 'ghrepo',
    args: ['OpenAI/Node'],
    rawArgs: 'OpenAI/Node',
  });
  assert.equal(message.content, '!ghrepo OpenAI/Node');
});

test('ignores bots, DMs, non-prefix messages and prefix-only messages', () => {
  assert.equal(
    parsePrefixMessage({ content: '!ping', author: { bot: true }, guild: {} }, '!'),
    null,
  );
  assert.equal(parsePrefixMessage({ content: '!ping', author: { bot: false } }, '!'), null);
  assert.equal(
    parsePrefixMessage({ content: 'ping', author: { bot: false }, guild: {} }, '!'),
    null,
  );
  assert.equal(parsePrefixMessage({ content: '!', author: { bot: false }, guild: {} }, '!'), null);
});

test('handles case-insensitive command names and whitespace', () => {
  assert.deepEqual(
    parsePrefixMessage({ content: '!PiNg   one   two ', author: { bot: false }, guild: {} }, '!'),
    {
      name: 'ping',
      args: ['one', 'two'],
      rawArgs: 'one   two',
    },
  );
});
