import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runMigrations } from './migrate.js';

async function withMigrations(files, callback) {
  const directory = await mkdtemp(join(tmpdir(), 'program-bot-migrations-'));
  try {
    for (const [name, sql] of Object.entries(files)) {
      await writeFile(join(directory, name), sql, 'utf8');
    }
    return await callback(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function fakePool({ applied = [], failOnSql, failOnUnlock = false } = {}) {
  const state = {
    applied: [...applied],
    executed: [],
    lock: false,
    released: false,
    releaseError: undefined,
  };
  const client = {
    async query(sql, values = []) {
      const normalized = sql.trim();
      if (normalized.startsWith('SELECT pg_advisory_lock')) {
        assert.equal(state.lock, false, 'migration lock must be acquired once');
        state.lock = true;
        return { rows: [] };
      }
      if (normalized.startsWith('SELECT pg_advisory_unlock')) {
        if (failOnUnlock) throw new Error('unlock failed');
        state.lock = false;
        return { rows: [] };
      }
      if (normalized.startsWith('CREATE TABLE IF NOT EXISTS public.schema_migrations')) {
        return { rows: [] };
      }
      if (normalized.startsWith('SELECT version, name, checksum FROM public.schema_migrations')) {
        return { rows: state.applied.map((row) => ({ ...row })) };
      }
      if (normalized === 'BEGIN') return { rows: [] };
      if (normalized === 'COMMIT') return { rows: [] };
      if (normalized === 'ROLLBACK') {
        state.applied = state.applied.filter((row) => row.committed);
        return { rows: [] };
      }
      if (normalized.startsWith('INSERT INTO public.schema_migrations')) {
        state.applied.push({
          version: values[0],
          name: values[1],
          checksum: values[2],
          committed: true,
        });
        return { rows: [] };
      }
      if (failOnSql && normalized === failOnSql) throw new Error('migration SQL failed');
      state.executed.push(normalized);
      return { rows: [] };
    },
    release(error) {
      state.released = true;
      state.releaseError = error;
    },
  };
  return { state, pool: { connect: async () => client } };
}

test('applies migrations in version order and records checksums', async () => {
  await withMigrations(
    {
      '000002_add_index.sql': 'CREATE INDEX sample_idx ON sample(id);',
      '000001_create_table.sql': 'CREATE TABLE sample (id integer);',
      'README.txt': 'ignored',
    },
    async (directory) => {
      const { state, pool } = fakePool();
      const result = await runMigrations(pool, directory);
      assert.deepEqual(result.applied, ['000001', '000002']);
      assert.deepEqual(state.executed, [
        'CREATE TABLE sample (id integer);',
        'CREATE INDEX sample_idx ON sample(id);',
      ]);
      assert.equal(state.applied.length, 2);
      assert.equal(state.lock, false);
      assert.equal(state.released, true);
    },
  );
});

test('skips migrations already recorded with the same checksum', async () => {
  await withMigrations({ '000001_initial.sql': 'SELECT 1;' }, async (directory) => {
    const { state, pool } = fakePool();
    const first = await runMigrations(pool, directory);
    const second = await runMigrations(pool, directory);
    assert.deepEqual(first.applied, ['000001']);
    assert.deepEqual(second.applied, []);
    assert.equal(state.executed.filter((sql) => sql === 'SELECT 1;').length, 1);
  });
});

test('refuses to run when an applied migration file has changed', async () => {
  await withMigrations({ '000001_initial.sql': 'SELECT 1;' }, async (directory) => {
    const { pool } = fakePool({
      applied: [
        { version: '000001', name: '000001_initial.sql', checksum: 'wrong', committed: true },
      ],
    });
    await assert.rejects(() => runMigrations(pool, directory), /checksum mismatch/);
  });
});

test('rolls back failed migration SQL and releases the advisory lock', async () => {
  await withMigrations({ '000001_initial.sql': 'SELECT FAIL;' }, async (directory) => {
    const { state, pool } = fakePool({ failOnSql: 'SELECT FAIL;' });
    await assert.rejects(() => runMigrations(pool, directory), /migration SQL failed/);
    assert.equal(state.lock, false);
    assert.equal(state.released, true);
    assert.equal(state.applied.length, 0);
  });
});

test('rejects unsafe or ambiguous migration filenames', async () => {
  await withMigrations(
    {
      '000001_first.sql': 'SELECT 1;',
      '000001_second.sql': 'SELECT 2;',
    },
    async (directory) => {
      const { pool } = fakePool();
      await assert.rejects(() => runMigrations(pool, directory), /Duplicate migration version/i);
    },
  );
});

test('rejects non-numbered SQL migration files', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'program-bot-migrations-'));
  try {
    await mkdir(join(directory, 'nested'));
    await writeFile(join(directory, 'initial.sql'), 'SELECT 1;');
    const { pool } = fakePool();
    await assert.rejects(() => runMigrations(pool, directory), /Invalid migration filename/i);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('rejects database migration versions that have no local source file', async () => {
  await withMigrations({ '000001_initial.sql': 'SELECT 1;' }, async (directory) => {
    const { pool } = fakePool({
      applied: [
        {
          version: '000099',
          name: '000099_removed.sql',
          checksum: 'a'.repeat(64),
          committed: true,
        },
      ],
    });
    await assert.rejects(() => runMigrations(pool, directory), /unknown migration version/);
  });
});

test('releases the database connection even if advisory unlock fails', async () => {
  await withMigrations({ '000001_initial.sql': 'SELECT 1;' }, async (directory) => {
    const { state, pool } = fakePool({ failOnUnlock: true });
    await assert.rejects(() => runMigrations(pool, directory), /unlock failed/);
    assert.equal(state.released, true);
    assert.match(state.releaseError.message, /unlock failed/);
  });
});
