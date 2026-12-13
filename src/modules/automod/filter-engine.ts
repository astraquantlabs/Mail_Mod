import { detectMessage, type Detection } from "./detector";
import { getFilterForRule, type AutomodFilterId, type AutomodFilterSettings } from "./settings";
export type FilterHit = { filterId: AutomodFilterId; heat: number; reason: string; rule: string };
export function toFilterHits(findings: Detection[], settings: AutomodFilterSettings): FilterHit[] {
  const hits: FilterHit[] = [];
  for (const finding of findings) {
    const filterId = getFilterForRule(finding.rule);
    if (!filterId || !settings[filterId]?.enabled) continue;
    hits.push({ filterId, heat: settings[filterId].heat, reason: finding.reason, rule: finding.rule });
  }
  return hits;
}
export function applyHeat(hits: FilterHit[], content: string, settings: AutomodFilterSettings): FilterHit[] {
  return hits.map(hit => {
    if (hit.filterId === "anti_caps") {
      const letters = [...content].filter(char => /\p{L}/u.test(char));
      const caps = letters.filter(char => char !== char.toLowerCase()).length;
      return { ...hit, heat: hit.heat * Math.max(1, caps) };
    }
    if (hit.filterId === "character_limit") return { ...hit, heat: hit.heat * Math.max(1, content.length - 1800) };
    return { ...hit, heat: Math.min(100, hit.heat) };
  }).filter(hit => Number.isFinite(hit.heat) && hit.heat > 0 && settings[hit.filterId].enabled);
}
export { detectMessage };
