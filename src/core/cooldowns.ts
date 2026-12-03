type Entry = { expiresAt: number; touchedAt: number };
export class Cooldowns {
  private readonly entries = new Map<string, Entry>();
  constructor(private readonly maxEntries = 20_000) {}
  check(key: string, durationMs: number, now = Date.now()): number {
    const old = this.entries.get(key);
    if (old && old.expiresAt > now) { old.touchedAt = now; return old.expiresAt - now; }
    this.entries.delete(key);
    if (durationMs <= 0) return 0;
    if (this.entries.size >= this.maxEntries) this.evictOldest(now);
    this.entries.set(key, { expiresAt: now + durationMs, touchedAt: now }); return 0;
  }
  private evictOldest(now: number): void {
    let keyToRemove: string | undefined; let oldest = Infinity;
    for (const [key, entry] of this.entries) {
      if (entry.expiresAt <= now) { this.entries.delete(key); return; }
      if (entry.touchedAt < oldest) { oldest = entry.touchedAt; keyToRemove = key; }
    }
    if (keyToRemove) this.entries.delete(keyToRemove);
  }
}
