import 'dotenv/config';
import process from 'node:process';

import { resolve } from 'node:path';
import { loadConfig } from '../src/utils/config.js';
import { createLogger } from '../src/utils/logger.js';
import { createPostgresPool, closePostgres } from '../src/database/postgres.js';
import { runMigrations } from '../src/database/migrate.js';

const config = loadConfig();
const logger = createLogger({ level: config.logLevel });
const pool = createPostgresPool(config);

try {
  const result = await runMigrations(pool, resolve('database/migrations'));
  logger.info({ applied: result.applied }, 'Database migrations completed');
} catch (error) {
  logger.error({ err: error }, 'Database migration failed');
  process.exitCode = 1;
} finally {
  await closePostgres(pool);
}
