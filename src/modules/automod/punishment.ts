import { DEFAULT_AUTOMOD_POLICY, type AutomodPolicyConfig } from "./config";

export type AutomodPunishment = { strikes: number; timeoutMs: number };

export function calculateAutomodPunishment(
  strikes: number,
  config: AutomodPolicyConfig = DEFAULT_AUTOMOD_POLICY,
): AutomodPunishment {
  const safe = Math.max(0, Math.floor(Number.isFinite(strikes) ? strikes : 0));
  const timeoutMinutes = safe >= config.secondTimeoutStrikes
    ? config.secondTimeoutMinutes
    : safe >= config.firstTimeoutStrikes ? config.firstTimeoutMinutes : 0;
  return { strikes: safe, timeoutMs: timeoutMinutes * 60_000 };
}
