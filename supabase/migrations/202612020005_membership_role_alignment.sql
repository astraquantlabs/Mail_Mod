-- Align legacy membership values with the role vocabulary used by the Go
-- dashboard and the membership escalation-guard policies.
-- Keep this migration safe for projects that already applied 001_initial_schema.

alter table public.guild_memberships
  drop constraint if exists guild_memberships_role_check;

update public.guild_memberships
set role = case role
  when 'administrator' then 'admin'
  when 'staff' then 'moderator'
  when 'member' then 'viewer'
  else role
end
where role in ('administrator', 'staff', 'member');

alter table public.guild_memberships
  add constraint guild_memberships_role_check
  check (role in ('owner', 'admin', 'moderator', 'viewer'));
