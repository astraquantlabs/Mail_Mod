export type AntiNukeRiskEvent =
  | "channel_create"
  | "channel_delete"
  | "role_create"
  | "role_delete"
  | "member_kick"
  | "member_ban"
  | "bot_add"
  | "webhook_create"
  | "webhook_update"
  | "webhook_delete"
  | "dangerous_role_update"
  | "dangerous_member_role_grant";

const ESCALATION_EVENTS: ReadonlySet<string> = new Set<AntiNukeRiskEvent>([
  "channel_create",
  "channel_delete",
  "role_create",
  "role_delete",
  "member_kick",
  "member_ban",
  "bot_add",
  "webhook_create",
  "webhook_update",
  "webhook_delete",
  "dangerous_role_update",
  "dangerous_member_role_grant",
]);

export function isEscalationEvent(event: string): event is AntiNukeRiskEvent {
  return ESCALATION_EVENTS.has(event);
}

export function shouldEscalate(event: string, count: number, threshold: number): boolean {
  return isEscalationEvent(event) && Number.isInteger(count) && count >= threshold;
}

export function thresholdForEvent(event:AntiNukeRiskEvent,mode:"balanced"|"strict"):number{
 if(event==="channel_create"||event==="role_create")return mode==="strict"?5:7;
 return mode==="strict"?3:4;
}
