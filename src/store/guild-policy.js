const SNOWFLAKE = /^\d{17,20}$/u;

function parseStaffRoleIds(value) {
  let roles = value;
  if (typeof roles === 'string') {
    try {
      roles = JSON.parse(roles);
    } catch {
      throw new Error('Guild staff role settings contain invalid JSON');
    }
  }
  if (!Array.isArray(roles) || roles.some((id) => typeof id !== 'string' || !SNOWFLAKE.test(id))) {
    throw new Error('Guild staff role settings contain an invalid staff role ID');
  }
  return Object.freeze([...new Set(roles)]);
}

/**
 * Reads the existing bot_guilds approval registry and dashboard-owned
 * guild_settings.settings.staff_role_ids value. Uses the private bot DB pool;
 * never expose this store to browser routes.
 */
export function createGuildPolicyStore(pool) {
  if (typeof pool?.query !== 'function') {
    throw new TypeError('A PostgreSQL query-capable pool is required');
  }

  return Object.freeze({
    async getGuildPolicy(guildId) {
      if (typeof guildId !== 'string' || !SNOWFLAKE.test(guildId)) {
        throw new TypeError('Invalid Discord guild ID');
      }
      const result = await pool.query(
        `SELECT bg.approved,
                bg.installed,
                COALESCE(gs.settings->'staff_role_ids', '[]'::jsonb) AS staff_role_ids
           FROM public.bot_guilds AS bg
           LEFT JOIN public.guild_settings AS gs ON gs.guild_id = bg.guild_id
          WHERE bg.guild_id = $1
          LIMIT 1`,
        [guildId],
      );
      const row = result.rows?.[0];
      if (!row) {
        return Object.freeze({
          approved: false,
          installed: false,
          staffRoleIds: Object.freeze([]),
        });
      }
      if (typeof row.approved !== 'boolean' || typeof row.installed !== 'boolean') {
        throw new Error('Guild approval record is malformed');
      }
      return Object.freeze({
        approved: row.approved,
        installed: row.installed,
        staffRoleIds: parseStaffRoleIds(row.staff_role_ids),
      });
    },
  });
}
