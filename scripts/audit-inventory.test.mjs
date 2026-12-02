import test from 'node:test';
import assert from 'node:assert/strict';
import { auditInventory, extractPaths, findMissingEntries } from './audit-inventory.mjs';

test('reports every source path missing from the parity inventory', () => {
  const missing = findMissingEntries(
    ['bot/cogs/automod.py', 'bot/cogs/modmail.py', 'internal/moderation/service.go'],
    ['bot/cogs/automod.py', 'internal/moderation/service.go'],
  );
  assert.deepEqual(missing, ['bot/cogs/modmail.py']);
});

test('returns no missing entries when every source path is inventoried', () => {
  assert.deepEqual(
    auditInventory({
      sourcePaths: ['bot/cogs/automod.py'],
      inventoryPaths: ['bot/cogs/automod.py'],
    }),
    { ok: true, missing: [] },
  );
});

test('does not treat duplicate inventory entries as missing paths', () => {
  assert.deepEqual(
    findMissingEntries(['bot/cogs/automod.py'], ['bot/cogs/automod.py', 'bot/cogs/automod.py']),
    [],
  );
});

test('extracts exact backtick-delimited paths from the parity matrix', () => {
  assert.deepEqual(extractPaths('Path: `bot/cogs/automod.py` and `internal/moderation`.'), [
    'bot/cogs/automod.py',
    'internal/moderation',
  ]);
});

test('rejects malformed audit inputs instead of silently passing', () => {
  assert.throws(() => findMissingEntries('not-an-array', []), TypeError);
});
