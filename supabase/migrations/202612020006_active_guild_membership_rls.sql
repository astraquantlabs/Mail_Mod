-- Revoke tenant access immediately when a bot installation is revoked or
-- removed. Earlier has_guild_role() policies checked membership role only,
-- which could leave stale memberships authorized through direct Supabase REST
-- calls even though the Go dashboard correctly rejected the guild.
create or replace function public.has_guild_role(target_guild_id text, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.global_owners go
    where go.user_id = (select auth.uid())
  ) or exists (
    select 1
    from public.guild_memberships gm
    join public.bot_guilds bg on bg.guild_id = gm.guild_id
    where gm.guild_id = target_guild_id
      and gm.user_id = (select auth.uid())
      and gm.role = any(allowed_roles)
      and bg.approved = true
      and bg.installed = true
  );
$$;

revoke all on function public.has_guild_role(text, text[]) from public;
grant execute on function public.has_guild_role(text, text[]) to authenticated;
