import { PermissionFlagsBits, type GuildMember } from "discord.js";
import type { AccessLevel } from "./command-types";
import { getGuildSettings } from "../database/repositories/guild-settings";
export function hasAccess(level: AccessLevel, member: GuildMember | null): boolean {
  if (level === "public") return true;
  if (!member) return false;
  if (member.id === member.guild.ownerId || member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  if (level === "admin") return member.permissions.has(PermissionFlagsBits.ManageGuild);
  const roleId = getGuildSettings(member.guild.id).staffRoleId;
  return Boolean(roleId && member.roles.cache.has(roleId));
}
