import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const MIGRATION_LOCK_KEY = '7420192603';
const MIGRATION_NAME = /^(\d{6})_([a-z0-9][a-z0-9_-]*)\.sql$/u;
const MAX_MIGRATION_BYTES = 2 * 1024 * 1024;

function checksum(content) {
  return createHash('sha256').update(content).digest('hex');
}

async function discoverMigrations(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const migrations = [];
  const versions = new Set();

  for (const entry of entries) {
    if (!entry.name.endsWith('.sql')) continue;
    const match = MIGRATION_NAME.exec(entry.name);
    if (!match || !entry.isFile()) {
      throw new Error(`Invalid migration filename: ${entry.name}`);
    }

    const [, version] = match;
    if (versions.has(version)) {
      throw new Error(`Duplicate migration version: ${version}`);
    }
    versions.add(version);

    const path = join(directory, entry.name);
    const content = await readFile(path);
    if (content.length === 0 || content.length > MAX_MIGRATION_BYTES) {
      throw new Error(`Migration ${entry.name} is empty or exceeds the 2 MiB limit`);
    }

    migrations.push({
      version,
      name: entry.name,
      sql: content.toString('utf8'),
      checksum: checksum(content),
    });
  }

  migrations.sort((left, right) => left.version.localeCompare(right.version));
  return migrations;
}

async function applyOne(client, migration) {
  await client.query('BEGIN');
  try {
    await client.query(migration.sql);
    await client.query(
      'INSERT INTO public.schema_migrations (version, name, checksum) VALUES ($1, $2, $3)',
      [migration.version, migration.name, migration.checksum],
    );
    await client.query('COMMIT');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Preserve the migration error; PostgreSQL will discard an open transaction on release.
    }
    throw error;
  }
}

/**
 * Applies immutable, numbered SQL migrations in order.
 *
 * This runner never discovers or applies files from supabase/migrations.
 * Production migrations must be reviewed and explicitly run by an operator.
 */
export async function runMigrations(pool, directory) {
  if (!pool || typeof pool.connect !== 'function') {
    throw new TypeError('A PostgreSQL pool is required');
  }
  if (typeof directory !== 'string' || directory.length === 0) {
    throw new TypeError('A migration directory is required');
  }

  const migrations = await discoverMigrations(directory);
  const client = await pool.connect();
  let lockAcquired = false;
  let primaryError;
  let cleanupError;
  let migrationResult;

  try {
    await client.query('SELECT pg_advisory_lock($1::bigint)', [MIGRATION_LOCK_KEY]);
    lockAcquired = true;
    await client.query(
      'CREATE TABLE IF NOT EXISTS public.schema_migrations (' +
      'version char(6) PRIMARY KEY, ' +
      'name text NOT NULL UNIQUE, ' +
      'checksum char(64) NOT NULL, ' +
      'applied_at timestamptz NOT NULL DEFAULT now()' +
      ')',
    );

    const result = await client.query(
      'SELECT version, name, checksum FROM public.schema_migrations ORDER BY version',
    );
    const appliedByVersion = new Map(
      result.rows.map((row) => [String(row.version).trim(), row]),
    );
    const availableVersions = new Set(migrations.map((migration) => migration.version));

    for (const version of appliedByVersion.keys()) {
      if (!availableVersions.has(version)) {
        throw new Error(`Database contains unknown migration version: ${version}`);
      }
    }

    const applied = [];
    for (const migration of migrations) {
      const existing = appliedByVersion.get(migration.version);
      if (existing) {
        if (existing.name !== migration.name || existing.checksum !== migration.checksum) {
          throw new Error(`Migration checksum mismatch for ${migration.version}`);
        }
        continue;
      }

      await applyOne(client, migration);
      applied.push(migration.version);
    }

    migrationResult = Object.freeze({ applied: Object.freeze(applied) });
  } catch (error) {
    primaryError = error;
  } finally {
    if (lockAcquired) {
      try {
        await client.query('SELECT pg_advisory_unlock($1::bigint)', [MIGRATION_LOCK_KEY]);
      } catch (unlockError) {
        cleanupError = unlockError;
      }
    }
    client.release(cleanupError);
  }

  if (primaryError) throw primaryError;
  if (cleanupError) throw cleanupError;
  return migrationResult;
}
