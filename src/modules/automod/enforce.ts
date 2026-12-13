import { PermissionFlagsBits, type Guild, type GuildMember } from "discord.js";
import { getAutoMuteDurationMinutes, type AutomodFilterSetting } from "./settings";
import { autoMuteDurationMs } from "./heat";
export type EnforcementResult = { ok: boolean; action: string; reason?: string };
export async function enforcePunishment(guild: Guild, target: GuildMember, setting: AutomodFilterSetting, offences: number, reason: string): Promise<EnforcementResult> {
  const bot = await guild.members.fetchMe();
  if (target.id === guild.ownerId || target.roles.highest.comparePositionTo(bot.roles.highest) >= 0) return { ok: false, action: "none", reason: "Bot role hierarchy is insufficient." };
  try {
    if (setting.punishment === "kick") {
      if (!bot.permissions.has(PermissionFlagsBits.KickMembers)) return { ok: false, action: "none", reason: "Missing Kick Members permission." };
      await target.kick(reason); return { ok: true, action: "kick" };
    }
    if (setting.punishment === "ban") {
      if (!bot.permissions.has(PermissionFlagsBits.BanMembers)) return { ok: false, action: "none", reason: "Missing Ban Members permission." };
      await guild.members.ban(target.id, { reason }); return { ok: true, action: "ban" };
    }
    if (!bot.permissions.has(PermissionFlagsBits.ModerateMembers)) return { ok: false, action: "none", reason: "Missing Moderate Members permission." };
    const duration = setting.punishment === "mute" ? setting.durationMinutes * 60_000 : autoMuteDurationMs(offences);
    await target.timeout(Math.min(duration, 28 * 24 * 60 * 60_000), reason);
    return { ok: true, action: "timeout " + Math.round(duration / 60_000) + "m" };
  } catch (error) {
    return { ok: false, action: "none", reason: error instanceof Error ? error.message.slice(0, 180) : "Discord rejected the action." };
  }
}
export { getAutoMuteDurationMinutes };
