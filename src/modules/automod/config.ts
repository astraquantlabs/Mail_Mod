export type AutomodPolicyConfig = {
  deleteThreshold: number;
  firstTimeoutStrikes: number;
  firstTimeoutMinutes: number;
  secondTimeoutStrikes: number;
  secondTimeoutMinutes: number;
};

export const DEFAULT_AUTOMOD_POLICY: Readonly<AutomodPolicyConfig> = {
  deleteThreshold: 50,
  firstTimeoutStrikes: 3,
  firstTimeoutMinutes: 5,
  secondTimeoutStrikes: 5,
  secondTimeoutMinutes: 30,
};

export function readAutomodPolicy(value: unknown): AutomodPolicyConfig {
  const raw = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const candidate = { ...DEFAULT_AUTOMOD_POLICY, ...raw };
  if (!Number.isInteger(candidate.deleteThreshold) || candidate.deleteThreshold < 50 || candidate.deleteThreshold > 100 ||
      !Number.isInteger(candidate.firstTimeoutStrikes) || candidate.firstTimeoutStrikes < 1 || candidate.firstTimeoutStrikes > 20 ||
      !Number.isInteger(candidate.firstTimeoutMinutes) || candidate.firstTimeoutMinutes < 1 || candidate.firstTimeoutMinutes > 40320 ||
      !Number.isInteger(candidate.secondTimeoutStrikes) || candidate.secondTimeoutStrikes <= candidate.firstTimeoutStrikes || candidate.secondTimeoutStrikes > 30 ||
      !Number.isInteger(candidate.secondTimeoutMinutes) || candidate.secondTimeoutMinutes < 1 || candidate.secondTimeoutMinutes > 40320) {
    return { ...DEFAULT_AUTOMOD_POLICY };
  }
  return candidate;
}
