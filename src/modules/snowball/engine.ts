export const SNOWBALL_UPGRADES = { pockets: 100, shovel: 150, aim: 200, warmth: 125 } as const;
export type SnowballUpgrade = keyof typeof SNOWBALL_UPGRADES;
export const MAX_UPGRADE_LEVEL = 20;

export function calculateHitChance(aimLevel: number): number {
  const safeLevel = Number.isFinite(aimLevel) ? aimLevel : 0;
  return Math.min(0.85, Math.max(0.1, 0.5 + safeLevel * 0.05));
}
export function calculateUpgradeCost(base: number, level: number): number {
  if (!Number.isSafeInteger(base) || base < 1 || !Number.isSafeInteger(level) || level < 0) {
    throw new RangeError("Upgrade base and level must be non-negative safe integers.");
  }
  return Math.floor(base * (1 + level * 0.75));
}
export function getUpgradeCost(key: string, level: number): number | null {
  if (!Object.hasOwn(SNOWBALL_UPGRADES, key) || !Number.isSafeInteger(level) || level < 0 || level >= MAX_UPGRADE_LEVEL) return null;
  return calculateUpgradeCost(SNOWBALL_UPGRADES[key as SnowballUpgrade], level);
}
export function rollSnowballHit(random = Math.random(), aimLevel = 0): boolean {
  return Number.isFinite(random) && random >= 0 && random < calculateHitChance(aimLevel);
}
export function snowballCapacity(pocketsLevel: number): number {
  return 20 + Math.max(0, Math.floor(pocketsLevel)) * 10;
}
export function snowballCollectCooldown(warmthLevel: number): number {
  return Math.max(15_000, 60_000 - Math.max(0, Math.floor(warmthLevel)) * 5_000);
}
export function snowballCollectAmount(shovelLevel: number, remainingCapacity: number): number {
  return Math.max(0, Math.min(3 + Math.max(0, Math.floor(shovelLevel)), remainingCapacity));
}
