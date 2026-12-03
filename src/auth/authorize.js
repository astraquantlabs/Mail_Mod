import { PermissionFlagsBits } from 'discord.js';

const SNOWFLAKE = /^\d{17,20}$/u;
const ACCESS_LEVELS = new Set(['member', 'staff', 'manager', 'dashboard_only']);

function denied(reason) {
  return Object.freeze({ allowed: false, reason });
}

function allowed(reason) {
  return Object.freeze({ allowed: true, reason });
}

function hasRole(member, roleId) {
  return Boolean(member?.roles?.cache?.has?.(roleId));
}

function hasManageGuild(member) {
  try {
    return Boolean(member?.permissions?.has?.(PermissionFlagsBits.ManageGuild));
  } catch {
    return false;
  }
}

/**
 * Creates the single server-side authorization policy used by prefix and slash
 * dispatch. The policy store must read the private, authoritative guild registry.
 */
export function createCommandAuthorizer({ policyStore, memberResolver, logger }) {
  if (typeof policyStore?.getGuildPolicy !== 'function') {
    throw new TypeError('Guild policy store is required');
  }
  if (typeof memberResolver !== 'undefined' && typeof memberResolver !== 'function') {
    throw new TypeError('Member resolver must be a function');
  }

  const resolveMember =
    memberResolver ??
    (async ({ guild, member, userId, guildId }) => {
      if (
        member?.user?.id === userId &&
        member.guild?.id === guildId &&
        typeof member.roles?.cache?.has === 'function' &&
        typeof member.permissions?.has === 'function'
      ) {
        return member;
      }
      if (typeof guild?.members?.fetch === 'function') return guild.members.fetch(userId);
      return null;
    });

  return async function authorizeCommand({ command, guildId, userId, guild, member }) {
    if (!command || !ACCESS_LEVELS.has(command.access)) {
      return denied('invalid_command_policy');
    }
    if (command.access === 'dashboard_only') return denied('dashboard_only');
    if (
      typeof guildId !== 'string' ||
      !SNOWFLAKE.test(guildId) ||
      typeof userId !== 'string' ||
      !SNOWFLAKE.test(userId) ||
      !guild ||
      guild.id !== guildId
    ) {
      return denied('invalid_guild_context');
    }

    try {
      const policy = await policyStore.getGuildPolicy(guildId);
      if (
        !policy ||
        policy.approved !== true ||
        policy.installed !== true ||
        !Array.isArray(policy.staffRoleIds) ||
        policy.staffRoleIds.some((id) => typeof id !== 'string' || !SNOWFLAKE.test(id))
      ) {
        return denied('guild_not_authorized');
      }

      const resolvedMember = await resolveMember({ guild, member, userId, guildId });
      if (
        !resolvedMember ||
        resolvedMember.user?.id !== userId ||
        resolvedMember.guild?.id !== guildId ||
        typeof resolvedMember.roles?.cache?.has !== 'function' ||
        typeof resolvedMember.permissions?.has !== 'function'
      ) {
        return denied('member_mismatch');
      }

      if (command.access === 'member') return allowed('member');

      const isGuildOwner = guild.ownerId === userId;
      const canManageGuild = hasManageGuild(resolvedMember);
      if (isGuildOwner || canManageGuild) {
        return allowed(isGuildOwner ? 'guild_owner' : 'manage_guild');
      }

      if (command.access === 'manager') return denied('insufficient_permissions');

      if (policy.staffRoleIds.some((roleId) => hasRole(resolvedMember, roleId))) {
        return allowed('staff_role');
      }
      return denied('insufficient_permissions');
    } catch (error) {
      logger?.warn?.('Command authorization failed closed', {
        command: command.name,
        guildId,
        userId,
        error,
      });
      return denied('authorization_unavailable');
    }
  };
}
