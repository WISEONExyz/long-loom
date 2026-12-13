-- Long Loom web app: wallet-signed seals, witnesses, watch + alerts, Seeker badge.
-- Run once in the Supabase SQL editor, after 001_mints.sql. Safe to run again.

-- Seals are signed by the user's wallet; the sponsor only pays.
alter table public.mints add column if not exists sealer text;
alter table public.mints add column if not exists sealer_sig text;
alter table public.mints add column if not exists caller text;
alter table public.mints add column if not exists caller_link text;
alter table public.mints add column if not exists seeker boolean not null default false;
alter table public.mints add column if not exists verdict text;
create index if not exists mints_caller_idx on public.mints (caller);
create index if not exists mints_sealer_idx on public.mints (sealer);

-- A prepared seal: the frozen recipe and the exact message the wallet must sign.
-- Lives 10 minutes; used once (used_at), so a signature can't be replayed.
create table if not exists public.seal_claims (
  id uuid primary key default gen_random_uuid(),
  token text not null,
  date date not null,
  cluster text not null,
  sealer text not null,
  caller text,
  caller_link text,
  recipe jsonb not null,
  recipe_hash text not null,
  verdict text,
  message text not null,
  ip_hash text not null,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create index if not exists seal_claims_sealer_idx on public.seal_claims (sealer, created_at);

-- Witnesses: other wallets that signed "Long Loom witness" for a sealed receipt. Off-chain, free.
create table if not exists public.witnesses (
  id bigserial primary key,
  asset text not null,
  wallet text not null,
  signature text not null,
  nonce text not null,
  created_at timestamptz not null default now(),
  unique (asset, wallet)
);

-- Watch: a random watcher id in an httpOnly cookie owns the list; a wallet can be linked later.
create table if not exists public.watchers (
  id uuid primary key default gen_random_uuid(),
  wallet text,
  telegram_chat_id bigint,
  link_token text unique,
  created_at timestamptz not null default now()
);
create table if not exists public.watches (
  id bigserial primary key,
  watcher_id uuid not null references public.watchers (id) on delete cascade,
  token text not null,
  symbol text,
  rules jsonb not null default '{}'::jsonb,
  last_state jsonb,
  last_notified jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (watcher_id, token)
);
create table if not exists public.push_subscriptions (
  id bigserial primary key,
  watcher_id uuid not null references public.watchers (id) on delete cascade,
  endpoint text not null unique,
  keys jsonb not null,
  created_at timestamptz not null default now()
);

-- Seeker Genesis Token: one SGT badges one wallet.
create table if not exists public.sgt_claims (
  sgt_mint text primary key,
  wallet text not null,
  verified_at timestamptz not null default now()
);

-- Telegram bot rate limits, per chat.
create table if not exists public.bot_replies (
  id bigserial primary key,
  chat_id bigint not null,
  created_at timestamptz not null default now()
);
create index if not exists bot_replies_chat_idx on public.bot_replies (chat_id, created_at);

-- Only the server (service role) reads and writes these. Sealed mints stay publicly readable (001).
alter table public.seal_claims enable row level security;
alter table public.witnesses enable row level security;
alter table public.watchers enable row level security;
alter table public.watches enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.sgt_claims enable row level security;
alter table public.bot_replies enable row level security;
