import { URL } from 'node:url';
import pg from 'pg';

const { Pool } = pg;

function validateDatabaseUrl(databaseUrl) {
  let parsed;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error('Invalid DATABASE_URL');
  }
  if (
    !['postgres:', 'postgresql:'].includes(parsed.protocol) ||
    !parsed.hostname ||
    !parsed.username ||
    !parsed.password
  ) {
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

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SNOWFLAKE_PATTERN = /^\d{17,20}$/;

async function runTransaction(pool, operation) {
  if (!pool || typeof pool.connect !== 'function') {
    throw new Error('PostgreSQL pool does not support transactions');
  }
  const client = await pool.connect();
  let started = false;
  try {
    await client.query('BEGIN');
    started = true;
    const result = await operation(client);
    await client.query('COMMIT');
    started = false;
    return result;
  } catch (error) {
    if (started) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Preserve the original database or application failure.
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Dashboard transactions must receive identity only from a verified OAuth
 * session. Never pass a request-body user ID to this function.
 */
export async function withGuildTransaction(pool, context, operation) {
  if (
    !UUID_PATTERN.test(context?.userId ?? '') ||
    !SNOWFLAKE_PATTERN.test(context?.guildId ?? '')
  ) {
    throw new Error('Invalid tenant identity');
  }
  return runTransaction(pool, async (client) => {
    await client.query('SET LOCAL ROLE authenticated');
    const claims = JSON.stringify({ sub: context.userId, role: 'authenticated' });
    await client.query(
      "SELECT set_config('request.jwt.claim.sub', $1, true), " +
        "set_config('request.jwt.claims', $2, true), " +
        "set_config('app.current_guild_id', $3, true)",
      [context.userId, claims, context.guildId],
    );
    return operation(client);
  });
}

/**
 * Service transactions are for trusted bot/worker code only. Browser routes
 * must use withGuildTransaction and RLS; service credentials never reach UI.
 */
export async function withServiceTransaction(pool, operation) {
  return runTransaction(pool, operation);
}
