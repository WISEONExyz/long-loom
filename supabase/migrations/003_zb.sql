-- Dead Threads (BNB Chain): private tips paid for with a shielded testnet ZEC deposit.
-- Run once in the Supabase SQL editor, after 002_web.sql. Safe to run again. Touches no existing table.

-- One row per claim. The proof was already checked against BNB Chain before the row is made.
create table if not exists public.zb_tips (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  -- both token addresses, lower case, smaller first: the same link in either order gives the same key
  pair_key text not null,
  token_a text not null,
  token_b text not null,
  how text not null check (how in ('same-main-wallet', 'direct-transfer')),
  proof text[] not null check (cardinality(proof) between 1 and 40),
  -- awaiting: no deposit yet. queued: deposit matched. refund: deposit arrived but can't be used.
  status text not null default 'awaiting' check (status in ('awaiting', 'queued', 'refund')),
  reason text check (reason in ('late', 'wrong_amount', 'already_proven')),
  txid text unique,
  refund_address text,
  from_block integer not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (status = 'awaiting' or (txid is not null and refund_address is not null))
);
-- Only the first proof of each link is accepted. Unpaid claims don't block anyone.
create unique index if not exists zb_tips_pair_idx on public.zb_tips (pair_key) where status = 'queued';
create index if not exists zb_tips_awaiting_idx on public.zb_tips (created_at) where status = 'awaiting';

-- Every deposit with a Dead Threads memo, so none is lost, whatever happened to its claim.
create table if not exists public.zb_deposits (
  txid text primary key,
  code text not null,
  amount_zat bigint not null,
  block integer not null,
  block_time timestamptz not null,
  refund_address text not null,
  -- queued: paid for a tip. refund: owed back. null: seen, not settled yet
  outcome text check (outcome in ('queued', 'refund')),
  reason text check (reason in ('late', 'wrong_amount', 'already_proven', 'extra', 'unknown_code'))
);

-- Request limits. Kept apart from tips on purpose: a hash that changes daily, and the hour only, never the exact time.
create table if not exists public.zb_attempts (
  id bigserial primary key,
  ip_hash text not null,
  hour timestamptz not null
);
create index if not exists zb_attempts_idx on public.zb_attempts (ip_hash, hour);

-- Only the server (service role) reads and writes these.
alter table public.zb_tips enable row level security;
alter table public.zb_deposits enable row level security;
alter table public.zb_attempts enable row level security;
