-- Supabase PostgreSQL schema for the private multi-tenant edition.
-- Apply through Supabase migrations. Every tenant-owned row carries guild_id.
-- Do not use the service-role key for browser/user-scoped requests.

create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  discord_user_id text not null unique,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.guilds (
  guild_id text primary key,
  guild_name text not null default '',
  bot_installed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.guild_memberships (
  guild_id text not null references public.guilds(guild_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','moderator','viewer')),
  created_at timestamptz not null default now(),
  primary key (guild_id, user_id)
);
create index if not exists guild_memberships_user_idx on public.guild_memberships(user_id, guild_id);

create table if not exists public.guild_settings (
  guild_id text primary key references public.guilds(guild_id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

create table if not exists public.automod_configs (
  guild_id text primary key references public.guilds(guild_id) on delete cascade,
  policy text not null default 'conservative' check (policy in ('conservative','balanced','strict')),
  config jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

create table if not exists public.automod_events (
  event_id uuid primary key default gen_random_uuid(),
  guild_id text not null references public.guilds(guild_id) on delete cascade,
  user_id text not null,
  category text not null,
  risk_score integer not null check (risk_score between 0 and 1000),
  decision text not null,
  evidence jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists automod_events_guild_created_idx on public.automod_events(guild_id, created_at desc);

create table if not exists public.modmail_tickets (
  ticket_id uuid primary key default gen_random_uuid(),
  guild_id text not null references public.guilds(guild_id) on delete cascade,
  user_id text not null,
  assigned_staff_id text,
  status text not null default 'open' check (status in ('open','assigned','waiting','closed','blocked')),
  subject text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists modmail_tickets_guild_status_idx on public.modmail_tickets(guild_id, status, updated_at desc);

create table if not exists public.modmail_messages (
  message_id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.modmail_tickets(ticket_id) on delete cascade,
  guild_id text not null references public.guilds(guild_id) on delete cascade,
  author_id text not null,
  body text not null,
  internal boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists modmail_messages_ticket_created_idx on public.modmail_messages(ticket_id, created_at);

create table if not exists public.audit_events (
  event_id uuid primary key default gen_random_uuid(),
  guild_id text references public.guilds(guild_id) on delete cascade,
  actor_user_id uuid references auth.users(id),
  actor_discord_id text,
  event_type text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_events_guild_created_idx on public.audit_events(guild_id, created_at desc);

-- Membership checks are SECURITY DEFINER to avoid recursive RLS evaluation.
create or replace function public.has_guild_role(target_guild_id text, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.guild_memberships gm
    where gm.guild_id = target_guild_id
      and gm.user_id = (select auth.uid())
      and gm.role = any(allowed_roles)
  );
$$;
revoke all on function public.has_guild_role(text, text[]) from public;
grant execute on function public.has_guild_role(text, text[]) to authenticated;

alter table public.user_profiles enable row level security;
alter table public.guilds enable row level security;
alter table public.guild_memberships enable row level security;
alter table public.guild_settings enable row level security;
alter table public.automod_configs enable row level security;
alter table public.automod_events enable row level security;
alter table public.modmail_tickets enable row level security;
alter table public.modmail_messages enable row level security;
alter table public.audit_events enable row level security;

create policy "profile self read" on public.user_profiles for select to authenticated using (user_id = (select auth.uid()));
create policy "guild members read own guilds" on public.guilds for select to authenticated using (public.has_guild_role(guild_id, array['owner','admin','moderator','viewer']));
create policy "members read own memberships" on public.guild_memberships for select to authenticated using (user_id = (select auth.uid()) or public.has_guild_role(guild_id, array['owner','admin']));
create policy "admins manage memberships" on public.guild_memberships for all to authenticated using (public.has_guild_role(guild_id, array['owner','admin'])) with check (public.has_guild_role(guild_id, array['owner','admin']));
create policy "members read guild settings" on public.guild_settings for select to authenticated using (public.has_guild_role(guild_id, array['owner','admin','moderator','viewer']));
create policy "admins update guild settings" on public.guild_settings for update to authenticated using (public.has_guild_role(guild_id, array['owner','admin'])) with check (public.has_guild_role(guild_id, array['owner','admin']));
create policy "admins insert guild settings" on public.guild_settings for insert to authenticated with check (public.has_guild_role(guild_id, array['owner','admin']));
create policy "members read automod config" on public.automod_configs for select to authenticated using (public.has_guild_role(guild_id, array['owner','admin','moderator','viewer']));
create policy "admins manage automod config" on public.automod_configs for all to authenticated using (public.has_guild_role(guild_id, array['owner','admin'])) with check (public.has_guild_role(guild_id, array['owner','admin']));
create policy "staff read automod events" on public.automod_events for select to authenticated using (public.has_guild_role(guild_id, array['owner','admin','moderator']));
create policy "staff read tickets" on public.modmail_tickets for select to authenticated using (public.has_guild_role(guild_id, array['owner','admin','moderator']));
create policy "staff update tickets" on public.modmail_tickets for update to authenticated using (public.has_guild_role(guild_id, array['owner','admin','moderator'])) with check (public.has_guild_role(guild_id, array['owner','admin','moderator']));
create policy "staff read messages" on public.modmail_messages for select to authenticated using (public.has_guild_role(guild_id, array['owner','admin','moderator']));
create policy "staff send messages" on public.modmail_messages for insert to authenticated with check (public.has_guild_role(guild_id, array['owner','admin','moderator']));
create policy "admins read audit" on public.audit_events for select to authenticated using (public.has_guild_role(guild_id, array['owner','admin']));


-- Global authorization requests are not tenant-readable by ordinary users.
-- Only the trusted Go service (service-role connection) may read or mutate them.
create table if not exists public.guild_applications (
  application_id uuid primary key default gen_random_uuid(),
  applicant_discord_id text not null,
  invite_url text not null,
  target_guild_id text not null,
  claimed_member_count integer not null check (claimed_member_count between 0 and 100000000),
  status text not null default 'pending' check (status in ('pending','approved','denied','expired')),
  decided_by_discord_id text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create unique index if not exists guild_applications_one_pending_per_guild
  on public.guild_applications(target_guild_id) where status='pending';
create index if not exists guild_applications_pending_created_idx
  on public.guild_applications(created_at) where status='pending';
alter table public.guild_applications enable row level security;

create table if not exists public.approved_guilds (
  guild_id text primary key,
  application_id uuid not null unique references public.guild_applications(application_id),
  approved_by_discord_id text not null,
  approved_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table public.approved_guilds enable row level security;

-- These tables intentionally have no authenticated-user policies. The
-- application workflow is global-owner-only and runs through the trusted
-- backend, never directly from browser JavaScript.
