-- Tighten tenant membership management. The prior broad admin policy
-- allowed a guild admin to grant themselves or another user the owner role.
-- Owner membership is provisioned only by the trusted backend after checking
-- the Discord guild owner; authenticated dashboard users cannot create it.

drop policy if exists "admins manage memberships" on public.guild_memberships;

create policy "guild owners manage non-owner memberships"
on public.guild_memberships
for all to authenticated
using (
  public.has_guild_role(guild_id, array['owner'])
  and role <> 'owner'
)
with check (
  public.has_guild_role(guild_id, array['owner'])
  and role in ('admin','moderator','viewer')
);

create policy "guild admins manage moderator and viewer memberships"
on public.guild_memberships
for all to authenticated
using (
  public.has_guild_role(guild_id, array['admin'])
  and role in ('moderator','viewer')
)
with check (
  public.has_guild_role(guild_id, array['admin'])
  and role in ('moderator','viewer')
);
