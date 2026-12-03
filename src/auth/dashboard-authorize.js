import { PermissionFlagsBits } from 'discord.js';

const SNOWFLAKE = /^\\d{17,20}$/u;

function denied(reason) {
  return Object.freeze({ allowed: false, reason });
}

function allowed(reason) {
  return Object.freeze({ allowed: true, reason });
}

function hasManageGuild(member) {
  try {
    return Boolean(member?.permissions?.has?.(PermissionFlagsBits.ManageGuild));
  } catch {
    return false;
  }
}

/**
 * Dashboard access is deliberately narrower than Discord staff-command access:
 * only the selected guild owner or a member with Manage Server may configure it.
 * Staff roles never grant dashboard access.
 */
export function createDashboardAuthorizer({ policyStore, memberResolver, logger }) {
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

  return async function authorizeDashboard({ guildId, userId, guild, member }) {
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
        typeof resolvedMember.permissions?.has !== 'function'
      ) {
        return denied('member_mismatch');
      }

      if (guild.ownerId === userId) return allowed('guild_owner');
      if (hasManageGuild(resolvedMember)) return allowed('manage_guild');
      return denied('insufficient_permissions');
    } catch (error) {
      logger?.warn?.('Dashboard authorization failed closed', { guildId, userId, error });
      return denied('authorization_unavailable');
    }
  };
}
