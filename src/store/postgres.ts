import { Pool, type PoolConfig } from 'pg';

export interface QueryResultLike {
  rows: unknown[];
}

export interface PostgresClientLike {
  query(text: string, values?: readonly unknown[]): Promise<QueryResultLike>;
  release(): void;
}

export interface PostgresPoolLike {
  query(text: string, values?: readonly unknown[]): Promise<QueryResultLike>;
  connect?: () => Promise<PostgresClientLike>;
  end(): Promise<void>;
}

export interface GuildTransactionContext {
  readonly userId: string;
  readonly guildId: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SNOWFLAKE_PATTERN = /^\d{17,20}$/;

type PoolFactory = (options: PoolConfig) => PostgresPoolLike;

function normalizeDatabaseURL(databaseURL: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(databaseURL);
  } catch {
    throw new Error('Invalid PostgreSQL URL');
  }

  if (
    !['postgres:', 'postgresql:'].includes(parsed.protocol) ||
    !parsed.hostname ||
    !parsed.username ||
    !parsed.password
  ) {
    throw new Error('Invalid PostgreSQL URL');
  }

  const sslMode = parsed.searchParams.get('sslmode');
  if (!['require', 'verify-ca', 'verify-full'].includes(sslMode ?? '')) {
    throw new Error('PostgreSQL URL must use sslmode=require or stronger');
  }

  // TLS is configured explicitly below so connection-string parsing cannot
  // silently weaken certificate verification for sslmode=require.
  parsed.searchParams.delete('sslmode');
  parsed.searchParams.delete('sslrootcert');
  parsed.searchParams.delete('sslcert');
  parsed.searchParams.delete('sslkey');
  return parsed;
}

export function createPostgresPool(
  databaseURL: string,
  factory: PoolFactory = (options) => new Pool(options),
): PostgresPoolLike {
  const parsed = normalizeDatabaseURL(databaseURL);
  const options: PoolConfig = {
    connectionString: parsed.toString(),
    max: 5,
    min: 0,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
    allowExitOnIdle: true,
    application_name: 'program-bot-node',
    keepAlive: true,
    statement_timeout: 10000,
    query_timeout: 15000,
    ssl: { rejectUnauthorized: true },
  };
  return factory(options);
}

export async function pingPostgres(pool: Pick<PostgresPoolLike, 'query'>): Promise<void> {
  await pool.query('SELECT 1');
}

/**
 * Runs dashboard work as the verified Supabase user, not as the privileged
 * bot connection role. userId MUST come from the server-validated OAuth
 * session; never accept it directly from a request body or query string.
 *
 * SET LOCAL and set_config(..., true) are transaction-scoped, preventing
 * identity/tenant state from surviving when the pool reuses a connection.
 */
export async function withGuildTransaction<T>(
  pool: PostgresPoolLike,
  context: GuildTransactionContext,
  operation: (client: PostgresClientLike) => Promise<T>,
): Promise<T> {
  if (!UUID_PATTERN.test(context.userId) || !SNOWFLAKE_PATTERN.test(context.guildId)) {
    throw new Error('Invalid tenant identity: expected a verified user UUID and Discord guild ID');
  }
  if (!pool.connect) {
    throw new Error('PostgreSQL pool does not support transactions');
  }

  const client = await pool.connect();
  let transactionStarted = false;
  try {
    await client.query('BEGIN');
    transactionStarted = true;
    await client.query('SET LOCAL ROLE authenticated');
    const claims = JSON.stringify({ sub: context.userId, role: 'authenticated' });
    await client.query(
      "SELECT set_config('request.jwt.claim.sub', $1, true), " +
        "set_config('request.jwt.claims', $2, true), " +
        "set_config('app.current_guild_id', $3, true)",
      [context.userId, claims, context.guildId],
    );
    const result = await operation(client);
    await client.query('COMMIT');
    transactionStarted = false;
    return result;
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Preserve the original operation/commit failure.
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Trusted bot workflows use the private database role and must never be
 * exposed to browser handlers. Tenant IDs still belong in every query.
 */
export async function withServiceTransaction<T>(
  pool: PostgresPoolLike,
  operation: (client: PostgresClientLike) => Promise<T>,
): Promise<T> {
  if (!pool.connect) throw new Error('PostgreSQL pool does not support transactions');
  const client = await pool.connect();
  let transactionStarted = false;
  try {
    await client.query('BEGIN');
    transactionStarted = true;
    const result = await operation(client);
    await client.query('COMMIT');
    transactionStarted = false;
    return result;
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Preserve the original failure.
      }
    }
    throw error;
  } finally {
    client.release();
  }
}
