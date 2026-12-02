-- Align the PostgreSQL schema with the Go storage adapter.
-- The bot's allowlist is global-owner controlled and is not user-editable.

create table if not exists public.bot_guilds (
  guild_id text primary key,
  guild_name text not null default '',
  approved boolean not null default false,
  installed boolean not null default false,
  approved_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.bot_guilds enable row level security;

create table if not exists public.global_owners (
  user_id uuid primary key references auth.users(id) on delete cascade,
  discord_user_id text not null unique,
  created_at timestamptz not null default now()
);
alter table public.global_owners enable row level security;

create table if not exists public.applications (
  application_id uuid primary key default gen_random_uuid(),
  applicant_discord_id text not null,
  invite_url text not null,
  target_guild_id text not null,
  target_guild_name text not null default '',
  claimed_member_count integer not null check (claimed_member_count between 0 and 100000000),
  verified_member_count integer,
  status text not null default 'pending' check (status in ('pending','approved','denied','expired')),
  decided_by_discord_id text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create unique index if not exists applications_one_pending_per_guild
  on public.applications(target_guild_id) where status='pending';
create index if not exists applications_created_idx on public.applications(created_at desc);
alter table public.applications enable row level security;

alter table public.guild_memberships
  add column if not exists discord_user_id text,
  add column if not exists can_manage boolean not null default false,
  add column if not exists source text not null default 'manual'
    check (source in ('discord','manual')),
  add column if not exists verified_at timestamptz;

-- The Go service only reads these global tables through its private database
-- connection. Authenticated browser clients receive no direct policies.
-- The existing audit_events table remains tenant-readable only through its
-- previously defined owner/admin policy.
