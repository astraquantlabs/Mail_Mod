-- Supabase PostgreSQL schema for the private multi-guild Programming Bot.
-- Apply through Supabase SQL Editor or Supabase CLI.
create extension if not exists pgcrypto;

create table if not exists public.bot_guilds (
 guild_id text primary key check (guild_id ~ '^[0-9]{17,20}$'),
 guild_name text not null default '', approved boolean not null default false,
 installed boolean not null default false, approved_at timestamptz,
 approved_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.global_owners (
 user_id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
create table if not exists public.guild_memberships (
 user_id uuid not null references auth.users(id) on delete cascade,
 guild_id text not null references public.bot_guilds(guild_id) on delete cascade,
 discord_user_id text not null check (discord_user_id ~ '^[0-9]{17,20}$'),
 role text not null check (role in ('owner','administrator','staff','member')),
 can_manage boolean not null default false, source text not null default 'discord' check (source in ('discord','manual')), verified_at timestamptz not null default now(),
 primary key (user_id,guild_id)
);
create index if not exists guild_memberships_guild_idx on public.guild_memberships(guild_id);
create table if not exists public.guild_settings (
 guild_id text primary key references public.bot_guilds(guild_id) on delete cascade,
 settings jsonb not null default '{}'::jsonb, revision bigint not null default 1,
 updated_by uuid references auth.users(id) on delete set null, updated_at timestamptz not null default now()
);
create table if not exists public.applications (
 application_id uuid primary key default gen_random_uuid(),
 applicant_discord_id text not null check (applicant_discord_id ~ '^[0-9]{17,20}$'),
 invite_url text not null, target_guild_name text not null default '', target_guild_id text not null check (target_guild_id ~ '^[0-9]{17,20}$'),
 claimed_member_count integer not null check (claimed_member_count >= 0),
 verified_member_count integer check (verified_member_count >= 0),
 status text not null default 'pending' check (status in ('pending','approved','denied','expired')),
 decided_by uuid references auth.users(id) on delete set null, decided_by_discord_id text, decided_at timestamptz,
 expires_at timestamptz not null, created_at timestamptz not null default now()
);
create index if not exists applications_status_created_idx on public.applications(status,created_at desc);
create table if not exists public.audit_events (
 event_id uuid primary key default gen_random_uuid(),
 actor_user_id uuid references auth.users(id) on delete set null,
 actor_discord_id text, guild_id text references public.bot_guilds(guild_id) on delete set null,
 event_type text not null, details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists audit_events_guild_created_idx on public.audit_events(guild_id,created_at desc);


create or replace function public.ensure_guild_settings_row()
returns trigger language plpgsql security definer set search_path = ''
as $
begin
 insert into public.guild_settings(guild_id) values (new.guild_id) on conflict(guild_id) do nothing;
 return new;
end;
$;
drop trigger if exists bot_guilds_create_settings on public.bot_guilds;
create trigger bot_guilds_create_settings after insert on public.bot_guilds
for each row execute function public.ensure_guild_settings_row();

create or replace function public.is_global_owner()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.global_owners go where go.user_id=(select auth.uid())); $$;

create or replace function public.can_manage_guild(target_guild_id text)
returns boolean language sql stable security definer set search_path = ''
as $$
 select public.is_global_owner() or exists (
  select 1 from public.guild_memberships gm join public.bot_guilds bg on bg.guild_id=gm.guild_id
  where gm.user_id=(select auth.uid()) and gm.guild_id=target_guild_id
   and gm.can_manage=true and bg.approved=true and bg.installed=true
 );
$$;

create or replace function public.stamp_guild_settings_update()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
 new.updated_at := now();
 new.revision := old.revision + 1;
 new.updated_by := (select auth.uid());
 return new;
end;
$$;
drop trigger if exists guild_settings_stamp_update on public.guild_settings;
create trigger guild_settings_stamp_update before update on public.guild_settings
for each row execute function public.stamp_guild_settings_update();

alter table public.bot_guilds enable row level security;
alter table public.global_owners enable row level security;
alter table public.guild_memberships enable row level security;
alter table public.guild_settings enable row level security;
alter table public.applications enable row level security;
alter table public.audit_events enable row level security;

create policy "users view their approved installed guilds" on public.bot_guilds
 for select to authenticated using (
  (approved=true and installed=true and exists (
   select 1 from public.guild_memberships gm where gm.guild_id=bot_guilds.guild_id and gm.user_id=(select auth.uid())
  )) or public.is_global_owner()
);
create policy "users view own guild memberships" on public.guild_memberships
 for select to authenticated using (user_id=(select auth.uid()) or public.is_global_owner());
create policy "authorized users read guild settings" on public.guild_settings
 for select to authenticated using (public.can_manage_guild(guild_id));
create policy "authorized users update guild settings" on public.guild_settings
 for update to authenticated using (public.can_manage_guild(guild_id))
 with check (public.can_manage_guild(guild_id));
create policy "global owners view own owner record" on public.global_owners
 for select to authenticated using (user_id=(select auth.uid()));
create policy "global owners view applications" on public.applications
 for select to authenticated using (public.is_global_owner());
create policy "global owners view audit events" on public.audit_events
 for select to authenticated using (public.is_global_owner() or (guild_id is not null and public.can_manage_guild(guild_id)));

grant select on public.bot_guilds,public.guild_memberships,public.global_owners,
 public.guild_settings,public.applications,public.audit_events to authenticated;
grant update(settings) on public.guild_settings to authenticated;
-- No authenticated writes to memberships, approvals, applications, or audit events.
-- Only trusted server workflows may write those records. Keep service-role keys private.
