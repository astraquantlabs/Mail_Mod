type HeatEntry = { heat: number; updatedAt: number };
const entries = new Map<string, HeatEntry>();
const MAX_ENTRIES = 10_000;
const DECAY_INTERVAL_MS = 3_000;

function keyFor(guildId: string, userId: string): string {
  return guildId + ":" + userId;
}

function decay(entry: HeatEntry, now: number): HeatEntry {
  const elapsed = Math.max(0, now - entry.updatedAt);
  const points = Math.floor(elapsed / DECAY_INTERVAL_MS);
  return { heat: Math.max(0, entry.heat - points), updatedAt: entry.updatedAt + points * DECAY_INTERVAL_MS };
}

export function getHeat(guildId: string, userId: string, now = Date.now()): number {
  const key = keyFor(guildId, userId);
  const entry = entries.get(key);
  if (!entry) return 0;
  const next = decay(entry, now);
  if (next.heat === 0) entries.delete(key);
  else entries.set(key, next);
  return next.heat;
}

export function addHeat(
  guildId: string,
  userId: string,
  amount: number,
  now = Date.now(),
): { heat: number; triggered: boolean } {
  const key = keyFor(guildId, userId);
  const existing = entries.get(key);
  const current = existing ? decay(existing, now).heat : 0;
  const addition = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const heat = Math.min(100, current + addition);
  const triggered = heat >= 100;
  if (triggered) entries.delete(key);
  else if (heat > 0) entries.set(key, { heat, updatedAt: now });
  if (entries.size > MAX_ENTRIES) {
    const excess = entries.size - MAX_ENTRIES;
    for (const id of entries.keys()) {
      entries.delete(id);
      if (entries.size <= MAX_ENTRIES - excess) break;
    }
  }
  return { heat, triggered };
}

export function clearHeatState(): void {
  entries.clear();
}
