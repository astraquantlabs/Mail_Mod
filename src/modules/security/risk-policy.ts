export type AntiNukeRiskEvent =
 | "channel_create" | "channel_delete" | "role_create" | "role_delete"
 | "member_kick" | "member_ban" | "bot_add"
 | "webhook_create" | "webhook_update" | "webhook_delete"
 | "dangerous_role_update" | "dangerous_member_role_grant";

export type AntiNukeRiskBucket =
 | "creation" | "deletion" | "member_enforcement" | "bot_add" | "webhooks" | "permissions";

const ESCALATION_EVENTS: ReadonlySet<string> = new Set<AntiNukeRiskEvent>([
 "channel_create", "channel_delete", "role_create", "role_delete", "member_kick", "member_ban",
 "bot_add", "webhook_create", "webhook_update", "webhook_delete", "dangerous_role_update",
 "dangerous_member_role_grant",
]);

export function isEscalationEvent(event: string): event is AntiNukeRiskEvent {
 return ESCALATION_EVENTS.has(event);
}

/** Keep unrelated administrative actions in separate counters to avoid mixed-event false bans. */
export function riskBucketForEvent(event: AntiNukeRiskEvent): AntiNukeRiskBucket {
 switch (event) {
  case "channel_create":
  case "role_create": return "creation";
  case "channel_delete":
  case "role_delete": return "deletion";
  case "member_kick":
  case "member_ban": return "member_enforcement";
  case "bot_add": return "bot_add";
  case "webhook_create":
  case "webhook_update":
  case "webhook_delete": return "webhooks";
  case "dangerous_role_update":
  case "dangerous_member_role_grant": return "permissions";
 }
}

export function shouldEscalate(event: string, count: number, threshold: number): boolean {
 return isEscalationEvent(event) && Number.isInteger(count) && count >= threshold;
}

export function thresholdForEvent(event: AntiNukeRiskEvent, mode: "balanced" | "strict"): number {
 if (event === "channel_create" || event === "role_create") return mode === "strict" ? 5 : 7;
 return mode === "strict" ? 3 : 4;
}
