-- Dead Threads: publishing tips to BSC testnet in batches, and payouts made by hand.
-- Run once in the Supabase SQL editor, after 003_zb.sql. Safe to run again. Touches only zb_ tables.

-- One transaction to the registry contract. The signed transaction is saved before it's sent, so a crash can only
-- ever lead to the same one being sent again, never a second one.
create table if not exists public.zb_batches (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('scheduled', 'demo')),
  status text not null default 'sending' check (status in ('sending', 'done', 'failed')),
  tx_hash text unique,
  raw_tx text,
  nonce integer,
  created_at timestamptz not null default now(),
  check ((tx_hash is null) = (raw_tx is null) and (tx_hash is null) = (nonce is null)),
  check (status <> 'done' or tx_hash is not null)
);
-- One at a time
create unique index if not exists zb_batches_sending_idx on public.zb_batches ((true)) where status = 'sending';

-- tip_id is random and made for the public record. It says nothing about the claim code.
alter table public.zb_tips add column if not exists batch_id uuid references public.zb_batches (id);
alter table public.zb_tips add column if not exists tip_id text unique;
alter table public.zb_tips add column if not exists recorded boolean not null default false;
create index if not exists zb_tips_token_a_idx on public.zb_tips (token_a) where recorded;
create index if not exists zb_tips_token_b_idx on public.zb_tips (token_b) where recorded;

-- The owner pays from their own wallet, then notes the payment here. One payment per deposit.
alter table public.zb_deposits add column if not exists payout_txid text unique;

alter table public.zb_batches enable row level security;
