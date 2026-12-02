-- Global owners are trusted across tenants; ordinary users remain bound to
-- their own guild membership. This keeps dashboard RLS aligned with the
-- separate global-owner authorization path in the Go backend.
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
    select 1 from public.guild_memberships gm
    where gm.guild_id = target_guild_id
      and gm.user_id = (select auth.uid())
      and gm.role = any(allowed_roles)
  );
$$;

revoke all on function public.has_guild_role(text, text[]) from public;
grant execute on function public.has_guild_role(text, text[]) to authenticated;

-- Audit AutoMod policy changes inside the database so the audit record cannot
-- be omitted by a dashboard client.
create or replace function public.audit_automod_config_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_events(guild_id, actor_user_id, event_type, details)
  values (
    new.guild_id,
    (select auth.uid()),
    case when tg_op = 'INSERT' then 'automod_config_created' else 'automod_config_updated' end,
    jsonb_build_object('policy', new.policy, 'config', new.config)
  );
  return new;
end;
$$;

revoke all on function public.audit_automod_config_change() from public;
drop trigger if exists automod_config_audit_trigger on public.automod_configs;
create trigger automod_config_audit_trigger
after insert or update on public.automod_configs
for each row execute function public.audit_automod_config_change();
