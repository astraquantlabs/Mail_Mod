export interface RuntimeServices {
  connectDatabase(): Promise<void>;
  connectRedis(): Promise<void>;
  loginDiscord(): Promise<void>;
  startHttp(): Promise<void>;
  closeHttp(): Promise<void>;
  closeDiscord(): Promise<void>;
  closeRedis(): Promise<void>;
  closeDatabase(): Promise<void>;
}

export interface RuntimeHandle {
  close(): Promise<void>;
}

/**
 * Starts dependencies in order and unwinds already-started services on error.
 * Shutdown is idempotent and always attempts every cleanup action.
 */
export async function startRuntime(services: RuntimeServices): Promise<RuntimeHandle> {
  const started: Array<() => Promise<void>> = [];
  const steps: Array<[() => Promise<void>, () => Promise<void>]> = [
    [services.connectDatabase, services.closeDatabase],
    [services.connectRedis, services.closeRedis],
    [services.loginDiscord, services.closeDiscord],
    [services.startHttp, services.closeHttp],
  ];

  try {
    for (const [start, stop] of steps) {
      await start();
      started.push(stop);
    }
  } catch (error) {
    for (const stop of started.reverse()) {
      try {
        await stop();
      } catch {
        /* preserve startup failure */
      }
    }
    throw error;
  }

  let closing: Promise<void> | undefined;
  return Object.freeze({
    close: () => {
      closing ??= (async () => {
        const failures: unknown[] = [];
        for (const stop of started.reverse()) {
          try {
            await stop();
          } catch (error) {
            failures.push(error);
          }
        }
        if (failures.length) {
          throw new AggregateError(failures, 'One or more runtime services failed to close');
        }
      })();
      return closing;
    },
  });
}
