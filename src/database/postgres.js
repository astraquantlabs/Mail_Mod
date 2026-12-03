import pg from 'pg';

const { Pool } = pg;

function validateDatabaseUrl(databaseUrl) {
  let parsed;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error('Invalid DATABASE_URL');
  }
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol) ||
      !parsed.hostname || !parsed.username || !parsed.password) {
    throw new Error('Invalid DATABASE_URL');
  }
  if (!['require', 'verify-ca', 'verify-full'].includes(parsed.searchParams.get('sslmode') ?? '')) {
    throw new Error('DATABASE_URL must specify sslmode=require or stronger');
  }
}

export function createPostgresPool(config, poolFactory = (options) => new Pool(options)) {
  validateDatabaseUrl(config.databaseUrl);
  return poolFactory({
    connectionString: config.databaseUrl,
    max: 5,
    min: 0,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
    allowExitOnIdle: true,
    application_name: 'program-bot',
    keepAlive: true,
    statement_timeout: 10000,
    query_timeout: 15000,
    ssl: { rejectUnauthorized: true },
  });
}

export async function pingPostgres(pool) {
  await pool.query('SELECT 1');
}

export async function closePostgres(pool) {
  if (pool) await pool.end();
}
