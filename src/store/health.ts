export type DependencyStatus = 'ok' | 'error';

export interface DependencyHealth {
  readonly postgres: DependencyStatus;
  readonly redis: DependencyStatus;
  readonly ready: boolean;
}

export interface DependencyChecks {
  readonly postgres: () => Promise<unknown>;
  readonly redis: () => Promise<unknown>;
}

/** Run both checks independently and never expose driver errors or credentials. */
export async function checkDependencies(
  checks: DependencyChecks,
): Promise<DependencyHealth> {
  const [postgres, redis] = await Promise.allSettled([
    checks.postgres(),
    checks.redis(),
  ]);
  const postgresStatus: DependencyStatus = postgres.status === 'fulfilled' ? 'ok' : 'error';
  const redisStatus: DependencyStatus = redis.status === 'fulfilled' ? 'ok' : 'error';

  return Object.freeze({
    postgres: postgresStatus,
    redis: redisStatus,
    ready: postgresStatus === 'ok' && redisStatus === 'ok',
  });
}
