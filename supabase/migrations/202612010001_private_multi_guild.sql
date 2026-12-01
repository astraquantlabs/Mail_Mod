-- Private Programming Bot: Supabase PostgreSQL schema.
-- Apply this migration to the Supabase project before starting the Go service.
-- All tenant data is keyed by Discord guild_id. Client access is constrained by RLS.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
    user_id uuid primary key references auth.users(id) on delete cascade,
    discord_user_id text unique not null,
    display_name text,
    avatar_url text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint profiles_discord_user_id_format check (discord_user_id ~ '^[0-9]{17,20}$')
);

create table if not exists public.global_owners (
    user_id uuid primary key references auth.users(id) on delete cascade,
    created_at timestamptz not null default now()
);

create table if not exists public.guilds (
    guild_id text primary key,
    name text not null,
    approved boolean not null default false,
    bot_installed boolean not null default false,
    installed_at timestamptz,
    approved_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint guilds_guild_id_format check (guild_id ~ '^[0-9]{17,20}$')
);

create table if not exists public.guild_memberships (
    guild_id text not null references public.guilds(guild_id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    discord_user_id text not null,
    role text not null default 'member'
        check (role in ('member', 'staff', 'admin', 'owner')),
    can_manage_settings boolean not null default false,
    verified_at timestamptz not null default now(),
    primary key (guild_id, user_id),
    constraint guild_memberships_discord_user_id_format check (discord_user_id ~ '^[0-9]{17,20}$')
);

create index if not exists guild_memberships_user_idx
    on public.guild_memberships(user_id, guild_id);

create table if not exists public.guild_settings (
    guild_id text primary key references public.guilds(guild_id) on delete cascade,
    settings jsonb not null default '{}'::jsonb,
    updated_by uuid references auth.users(id) on delete set null,
    updated_at timestamptz not null default now(),
    constraint guild_settings_object check (jsonb_typeof(settings) = 'object')
);

create table if not exists public.applications (
    application_id uuid primary key default gen_random_uuid(),
    applicant_discord_id text not null,
    invite_url text not null,
    target_guild_id text not null,
    claimed_member_count integer not null check (claimed_member_count >= 0),
    status text not null default 'pending'
        check (status in ('pending', 'approved', 'denied', 'expired')),
    decided_by uuid references auth.users(id) on delete set null,
    decided_at timestamptz,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null,
    constraint applications_applicant_id_format check (applicant_discord_id ~ '^[0-9]{17,20}$'),
    constraint applications_guild_id_format check (target_guild_id ~ '^[0-9]{17,20}$')
);

create index if not exists applications_status_created_idx
    on public.applications(status, created_at desc);

create table if not exists public.audit_events (
    event_id uuid primary key default gen_random_uuid(),
    actor_user_id uuid references auth.users(id) on delete set null,
    actor_discord_id text,
    guild_id text references public.guilds(guild_id) on delete set null,
    event_type text not null,
    details jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    constraint audit_events_details_object check (jsonb_typeof(details) = 'object')
);

create index if not exists audit_events_guild_created_idx
    on public.audit_events(guild_id, created_at desc);
create index if not exists audit_events_actor_created_idx
    on public.audit_events(actor_user_id, created_at desc);

-- SECURITY DEFINER helpers avoid recursive RLS lookups on memberships/owners.
create or replace function public.is_global_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.global_owners go
        where go.user_id = (select auth.uid())
    );
$$;

create or replace function public.can_manage_guild(target_guild_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select public.is_global_owner() or exists (
        select 1
        from public.guild_memberships gm
        where gm.guild_id = target_guild_id
          and gm.user_id = (select auth.uid())
          and (gm.can_manage_settings or gm.role in ('owner', 'admin'))
    );
$$;

create or replace function public.can_view_guild(target_guild_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select public.is_global_owner() or exists (
        select 1
        from public.guild_memberships gm
        where gm.guild_id = target_guild_id
          and gm.user_id = (select auth.uid())
    );
$$;

alter table public.profiles enable row level security;
alter table public.global_owners enable row level security;
alter table public.guilds enable row level security;
alter table public.guild_memberships enable row level security;
alter table public.guild_settings enable row level security;
alter table public.applications enable row level security;
alter table public.audit_events enable row level security;

-- Users can read their own profile. Profile identity fields are service-managed.
drop policy if exists profiles_select_self_or_owner on public.profiles;
create policy profiles_select_self_or_owner on public.profiles
for select to authenticated
using (user_id = (select auth.uid()) or public.is_global_owner());

-- Global owner records are not directly readable/writable by ordinary clients.
-- The Go service uses the server-only Supabase secret key for controlled bootstrap.

drop policy if exists guilds_select_accessible on public.guilds;
create policy guilds_select_accessible on public.guilds
for select to authenticated
using (public.can_view_guild(guild_id));

drop policy if exists memberships_select_self_or_owner on public.guild_memberships;
create policy memberships_select_self_or_owner on public.guild_memberships
for select to authenticated
using (user_id = (select auth.uid()) or public.is_global_owner());

drop policy if exists guild_settings_select_authorized on public.guild_settings;
create policy guild_settings_select_authorized on public.guild_settings
for select to authenticated
using (public.can_manage_guild(guild_id));

drop policy if exists guild_settings_insert_authorized on public.guild_settings;
create policy guild_settings_insert_authorized on public.guild_settings
for insert to authenticated
with check (public.can_manage_guild(guild_id));

drop policy if exists guild_settings_update_authorized on public.guild_settings;
create policy guild_settings_update_authorized on public.guild_settings
for update to authenticated
using (public.can_manage_guild(guild_id))
with check (public.can_manage_guild(guild_id));

drop policy if exists applications_select_owner on public.applications;
create policy applications_select_owner on public.applications
for select to authenticated
using (public.is_global_owner());

drop policy if exists applications_update_owner on public.applications;
create policy applications_update_owner on public.applications
for update to authenticated
using (public.is_global_owner())
with check (public.is_global_owner());

drop policy if exists audit_events_select_authorized on public.audit_events;
create policy audit_events_select_authorized on public.audit_events
for select to authenticated
using (
    public.is_global_owner()
    or (guild_id is not null and public.can_manage_guild(guild_id))
);

-- No authenticated-client INSERT/UPDATE/DELETE policies are intentionally
-- provided for profiles, global_owners, guilds, guild_memberships or audit_events.
-- Trusted Go service operations must validate Discord identity/permissions before
-- using the server-only secret key. Never expose that key to the browser.

revoke all on public.global_owners from anon, authenticated;
revoke all on public.profiles from anon;
revoke all on public.guilds from anon;
revoke all on public.guild_memberships from anon;
revoke all on public.guild_settings from anon;
revoke all on public.applications from anon;
revoke all on public.audit_events from anon;

grant select on public.profiles to authenticated;
grant select on public.guilds to authenticated;
grant select on public.guild_memberships to authenticated;
grant select, insert, update on public.guild_settings to authenticated;
grant select, update on public.applications to authenticated;
grant select on public.audit_events to authenticated;

grant execute on function public.is_global_owner() to authenticated;
grant execute on function public.can_manage_guild(text) to authenticated;
grant execute on function public.can_view_guild(text) to authenticated;
