export function parseMuteDuration(value: string): number | null {
  const match = value.trim().toLowerCase().match(/^(\d{1,5})\s*([mhd])$/u);
  if (!match) return null;
  const amount = Number(match[1]);
  const multiplier = match[2] === "m" ? 1 : match[2] === "h" ? 60 : 1440;
  const minutes = amount * multiplier;
  return Number.isInteger(minutes) && minutes >= 1 && minutes <= 40_320 ? minutes : null;
}
export function formatMuteDuration(minutes: number): string {
  if (minutes % 1440 === 0) return (minutes / 1440) + "d";
  if (minutes % 60 === 0) return (minutes / 60) + "h";
  return minutes + "m";
}