import 'dotenv/config';
import process from 'node:process';

import { resolve } from 'node:path';
import { createLogger } from '../src/utils/logger.js';
import { createPostgresPool, closePostgres } from '../src/database/postgres.js';
import { runMigrations } from '../src/database/migrate.js';

const logger = createLogger({ level: 'info' });
let pool;

try {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required to run migrations');
  }

  // The migration operator needs database credentials only; never require
  // Discord tokens, OAuth secrets or Redis credentials for schema changes.
  pool = createPostgresPool({ databaseUrl: process.env.DATABASE_URL });
  const result = await runMigrations(pool, resolve('database/migrations'));
  logger.info({ applied: result.applied }, 'Database migrations completed');
} catch (error) {
  logger.error({ err: error }, 'Database migration failed');
  process.exitCode = 1;
} finally {
  if (pool) await closePostgres(pool);
}
