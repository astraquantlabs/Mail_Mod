export type HeatState = {
  heat: number;
  lastUpdatedAt: number;
  offences: number;
  lastOffenceAt: number;
};

export type HeatResult = { state: HeatState; triggered: boolean };

export const HEAT_DECAY_INTERVAL_MS = 3_000;
export const HEAT_MAX = 100;
export const OFFENCE_RESET_MS = 24 * 60 * 60_000;
export const AUTO_MUTE_DURATIONS_MS = Object.freeze([
  5 * 60_000,
  15 * 60_000,
  60 * 60_000,
  6 * 60 * 60_000,
  24 * 60 * 60_000,
]);

export function createHeatState(now = 0): HeatState {
  return { heat: 0, lastUpdatedAt: now, offences: 0, lastOffenceAt: 0 };
}

export function advanceHeat(state: HeatState, addedHeat: number, now = Date.now()): HeatResult {
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : Date.now();
  const safeAdded = Number.isFinite(addedHeat) ? Math.max(0, Math.min(HEAT_MAX, addedHeat)) : 0;
  const elapsed = Math.max(0, safeNow - state.lastUpdatedAt);
  const decay = Math.floor(elapsed / HEAT_DECAY_INTERVAL_MS);
  const cooled = Math.max(0, state.heat - decay);
  const offences = state.lastOffenceAt > 0 && safeNow - state.lastOffenceAt >= OFFENCE_RESET_MS
    ? 0
    : Math.max(0, Math.floor(state.offences));
  const heat = Math.min(HEAT_MAX, cooled + safeAdded);
  const triggered = heat >= HEAT_MAX;

  if (!triggered) {
    return {
      triggered: false,
      state: { heat, lastUpdatedAt: safeNow, offences, lastOffenceAt: state.lastOffenceAt },
    };
  }

  return {
    triggered: true,
    state: { heat: 0, lastUpdatedAt: safeNow, offences: offences + 1, lastOffenceAt: safeNow },
  };
}

export function autoMuteDurationMs(offenceCount: number): number {
  const count = Number.isFinite(offenceCount) ? Math.max(1, Math.floor(offenceCount)) : 1;
  return AUTO_MUTE_DURATIONS_MS[Math.min(count, AUTO_MUTE_DURATIONS_MS.length) - 1]!;
}

type HeatEntry = { heat: number; updatedAt: number };
const entries = new Map<string, HeatEntry>();
const MAX_ENTRIES = 10_000;

function keyFor(guildId: string, userId: string): string {
  return guildId + ":" + userId;
}

function decayEntry(entry: HeatEntry, now: number): HeatEntry {
  const elapsed = Math.max(0, now - entry.updatedAt);
  const points = Math.floor(elapsed / HEAT_DECAY_INTERVAL_MS);
  return { heat: Math.max(0, entry.heat - points), updatedAt: entry.updatedAt + points * HEAT_DECAY_INTERVAL_MS };
}

export function getHeat(guildId: string, userId: string, now = Date.now()): number {
  const key = keyFor(guildId, userId);
  const entry = entries.get(key);
  if (!entry) return 0;
  const next = decayEntry(entry, now);
  if (next.heat === 0) entries.delete(key);
  else entries.set(key, next);
  return next.heat;
}

export function addHeat(guildId: string, userId: string, amount: number, now = Date.now()): { heat: number; triggered: boolean } {
  const key = keyFor(guildId, userId);
  const current = getHeat(guildId, userId, now);
  const addition = Number.isFinite(amount) ? Math.max(0, Math.min(HEAT_MAX, amount)) : 0;
  const heat = Math.min(HEAT_MAX, current + addition);
  const triggered = heat >= HEAT_MAX;
  if (triggered) entries.delete(key);
  else if (heat > 0) entries.set(key, { heat, updatedAt: now });
  if (entries.size > MAX_ENTRIES) {
    for (const id of entries.keys()) {
      entries.delete(id);
      if (entries.size <= MAX_ENTRIES) break;
    }
  }
  return { heat, triggered };
}

export function clearGuildHeatState(guildId: string): void {
  const prefix = guildId + ":";
  for (const key of entries.keys()) if (key.startsWith(prefix)) entries.delete(key);
}

export function clearHeatState(): void {
  entries.clear();
}
