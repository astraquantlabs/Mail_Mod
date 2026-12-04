import {
  AuditLogEvent,
  Events,
  PermissionFlagsBits,
  type Client,
  type Guild,
  type GuildAuditLogsEntry,
  type Role,
} from "discord.js";
import { isAllowlisted, recordSecurityEvent } from "../../database/repositories/security";
import { getGuildSettings } from "../../database/repositories/guild-settings";
import { logger } from "../../core/logger";
import { isEscalationEvent, riskBucketForEvent, shouldEscalate, thresholdForEvent, type AntiNukeRiskEvent } from "./risk-policy";

const windows = new Map<string, number[]>();
const seenEntries = new Map<string, number>();
const HIGH_RISK = [
  PermissionFlagsBits.Administrator,
  PermissionFlagsBits.ManageGuild,
  PermissionFlagsBits.ManageRoles,
  PermissionFlagsBits.ManageChannels,
  PermissionFlagsBits.BanMembers,
  PermissionFlagsBits.KickMembers,
] as const;

function hasNewDangerousPermissions(oldRole: Role, newRole: Role): boolean {
  return HIGH_RISK.some((permission) => !oldRole.permissions.has(permission) && newRole.permissions.has(permission));
}

const AUDIT_TYPES: Record<AntiNukeRiskEvent, AuditLogEvent> = {
  channel_create: AuditLogEvent.ChannelCreate,
  channel_delete: AuditLogEvent.ChannelDelete,
  role_create: AuditLogEvent.RoleCreate,
  role_delete: AuditLogEvent.RoleDelete,
  member_kick: AuditLogEvent.MemberKick,
  member_ban: AuditLogEvent.MemberBanAdd,
  bot_add: AuditLogEvent.BotAdd,
  webhook_create: AuditLogEvent.WebhookCreate,
  webhook_update: AuditLogEvent.WebhookUpdate,
  webhook_delete: AuditLogEvent.WebhookDelete,
  dangerous_role_update: AuditLogEvent.RoleUpdate,
  dangerous_member_role_grant: AuditLogEvent.MemberRoleUpdate,
};

function record(guildId: string, actorId: string, targetId: string, eventType: string, outcome: string, details: string): void {
  try {
    recordSecurityEvent({ guildId, actorId, targetId, eventType: "anti_nuke_" + eventType, outcome, details });
  } catch (error) {
    logger.error({ err: error, guildId }, "Failed to persist anti-nuke event");
  }
}

async function notify(guild: Guild, content: string): Promise<void> {
  const settings = getGuildSettings(guild.id);
  const channel = settings.modLogChannelId ? await guild.channels.fetch(settings.modLogChannelId).catch(() => null) : null;
  if (channel?.isTextBased() && "send" in channel) {
    await channel.send({ content, allowedMentions: { parse: [] } }).catch((error: unknown) => {
      logger.warn({ err: error, guildId: guild.id }, "Could not send anti-nuke alert");
    });
  }
}

async function inspect(guild: Guild, eventType: AntiNukeRiskEvent, targetId?: string, selectedEntry?: GuildAuditLogsEntry): Promise<void> {
  const settings = getGuildSettings(guild.id);
  if (settings.securityMode === "off" || !isEscalationEvent(eventType)) return;

  const now = Date.now();
  for (const [id, at] of seenEntries) if (now - at > 5 * 60_000) seenEntries.delete(id);
  for (const [id, times] of windows) if (!times.length || now - times[times.length - 1]! > 60_000) windows.delete(id);
  while (windows.size > 2_000) {
    const oldest = windows.keys().next().value as string | undefined;
    if (!oldest) break;
    windows.delete(oldest);
  }

  let entry = selectedEntry;
  if (!entry) {
    const logs = await guild.fetchAuditLogs({ type: AUDIT_TYPES[eventType], limit: 5 }).catch((error: unknown) => {
      logger.warn({ err: error, guildId: guild.id, eventType }, "Anti-nuke cannot read audit logs; View Audit Log is required");
      return null;
    });
    if (!logs) return;
    entry = logs.entries.find((item: GuildAuditLogsEntry) =>
      item.createdTimestamp > now - 15_000 && (!targetId || item.targetId === targetId),
    );
  }
  if (!entry?.id || !entry.executorId || entry.executorId === guild.client.user?.id) return;
  if (seenEntries.has(entry.id)) return;
  seenEntries.set(entry.id, now);
  if (seenEntries.size > 5_000) {
    const oldest = seenEntries.keys().next().value as string | undefined;
    if (oldest) seenEntries.delete(oldest);
  }

  const actorId = entry.executorId;
  if (actorId === guild.ownerId || isAllowlisted(guild.id, "trusted_admin", actorId)) return;

  const mode = settings.securityMode === "strict" ? "strict" : "balanced";
  const threshold = thresholdForEvent(eventType, mode);
  const windowMs = mode === "strict" ? 8_000 : 12_000;
  const bucket = riskBucketForEvent(eventType);\n  const key = guild.id + ":" + actorId + ":" + bucket;
  const recent = (windows.get(key) ?? []).filter((time) => now - time < windowMs);
  recent.push(now);
  windows.set(key, recent);
  record(guild.id, actorId, targetId ?? "", eventType, recent.length >= threshold ? "threshold" : "observed",
    "Audit entry " + entry.id + "; destructive events in window=" + recent.length);

  if (!shouldEscalate(eventType, recent.length, threshold)) {
    if (windows.size > 2_000) {
      for (const [id, times] of windows) if (!times.length || now - times[times.length - 1]! > windowMs * 2) windows.delete(id);
    }
    return;
  }

  const bot = await guild.members.fetchMe().catch(() => null);
  let outcome = "ban_failed";
  let detail = "Bot lacks Ban Members permission or could not resolve its member record.";
  const actor = await guild.members.fetch(actorId).catch(() => null);
  if (bot?.permissions.has(PermissionFlagsBits.BanMembers) && actor && actor.id !== guild.ownerId &&
      actor.roles.highest.position < bot.roles.highest.position) {
    try {
      await guild.members.ban(actorId, { reason: "Anti-nuke: repeated destructive actions detected in a short window." });
      outcome = "banned";
      detail = "Discord confirmed the ban.";
      windows.delete(key);
    } catch (error) {
      detail = error instanceof Error ? error.message.slice(0, 300) : "Discord rejected the ban request.";
    }
  } else if (actor?.id === guild.ownerId) {
    detail = "The server owner cannot be banned by the bot.";
  } else if (actor && bot && actor.roles.highest.position >= bot.roles.highest.position) {
    detail = "Bot role hierarchy is not high enough to ban the actor.";
  }

  record(guild.id, actorId, targetId ?? "", eventType, outcome, detail);
  await notify(guild, "Anti-nuke threshold reached for <@" + actorId + "> (" + recent.length + " " + bucket + " events). Ban outcome: " + outcome + ". " + detail);
}

async function inspectWebhookChanges(guild: Guild): Promise<void> {
  const types = ["webhook_create", "webhook_update", "webhook_delete"] as const;
  const now = Date.now();
  const batches = await Promise.all(types.map(async (type) => {
    const logs = await guild.fetchAuditLogs({ type: AUDIT_TYPES[type], limit: 5 }).catch((error: unknown) => {
      logger.warn({ err: error, guildId: guild.id, type }, "Could not inspect webhook audit log");
      return null;
    });
    return logs ? [...logs.entries.values()]
      .filter((entry) => entry.createdTimestamp > now - 15_000)
      .map((entry) => ({ type, entry })) : [];
  }));
  const latest = batches.flat().sort((left, right) => right.entry.createdTimestamp - left.entry.createdTimestamp)[0];
  if (latest) await inspect(guild, latest.type, undefined, latest.entry);
}

function safeInspectWebhook(guild: Guild): void {
  void inspectWebhookChanges(guild).catch((error: unknown) =>
    logger.error({ err: error, guildId: guild.id }, "Webhook anti-nuke inspection failed"),
  );
}

function safeInspect(guild: Guild, eventType: AntiNukeRiskEvent, targetId?: string): void {
  void inspect(guild, eventType, targetId).catch((error: unknown) =>
    logger.error({ err: error, guildId: guild.id, eventType }, "Anti-nuke event processing failed"),
  );
}

export function registerAntiNuke(client: Client): void {
  client.on(Events.ChannelCreate, (channel) => {
    if ("guild" in channel) safeInspect(channel.guild, "channel_create", channel.id);
  });
  client.on(Events.GuildRoleCreate, (role) => safeInspect(role.guild, "role_create", role.id));
  client.on(Events.ChannelDelete, (channel) => {
    if ("guild" in channel) safeInspect(channel.guild, "channel_delete", channel.id);
  });
  client.on(Events.GuildRoleDelete, (role) => safeInspect(role.guild, "role_delete", role.id));
  client.on(Events.GuildRoleUpdate, (oldRole, newRole) => {
    if (hasNewDangerousPermissions(oldRole, newRole)) safeInspect(newRole.guild, "dangerous_role_update", newRole.id);
  });
  client.on(Events.GuildMemberUpdate, (oldMember, newMember) => {
    const gained = newMember.roles.cache.filter((role) =>
      !oldMember.roles.cache.has(role.id) && HIGH_RISK.some((permission) => role.permissions.has(permission)),
    );
    if (gained.size) safeInspect(newMember.guild, "dangerous_member_role_grant", newMember.id);
  });
  client.on(Events.GuildMemberRemove, (member) => safeInspect(member.guild, "member_kick", member.id));
  client.on(Events.GuildMemberAdd, (member) => {
    if (member.user.bot) safeInspect(member.guild, "bot_add", member.id);
  });
  client.on(Events.GuildBanAdd, (ban) => safeInspect(ban.guild, "member_ban", ban.user.id));
  client.on(Events.WebhooksUpdate, (channel) => {
    if (!("guild" in channel)) return;
    safeInspectWebhook(channel.guild);
  });
}
