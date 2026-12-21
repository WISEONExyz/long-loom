-- Long Loom multi-chain: Solana + Base in the same tables.
-- Run once in the Supabase SQL editor, after 002_web.sql. Safe to run again.
-- Every existing row is Solana (the default), so nothing changes for current data or code:
-- rows written without a chain are Solana rows.

-- Seals: one per token per UTC day per cluster, now per chain too.
alter table public.mints add column if not exists chain text not null default 'solana';
alter table public.mints drop constraint if exists mints_token_date_cluster_key;
create unique index if not exists mints_chain_token_date_cluster_key on public.mints (chain, token, date, cluster);
create index if not exists mints_chain_date_idx on public.mints (chain, date, cluster);

-- Prepared seals carry the chain of the reading they freeze.
alter table public.seal_claims add column if not exists chain text not null default 'solana';

-- Witnesses sign a receipt; a Base receipt id (token id) could look like nothing on Solana,
-- but key by chain anyway so one wallet witnesses each receipt once per chain.
alter table public.witnesses add column if not exists chain text not null default 'solana';
alter table public.witnesses drop constraint if exists witnesses_asset_wallet_key;
create unique index if not exists witnesses_chain_asset_wallet_key on public.witnesses (chain, asset, wallet);

-- Watches: the same address string can't exist on both chains (base58 vs 0x…), but the key says which chain to read.
alter table public.watches add column if not exists chain text not null default 'solana';
alter table public.watches drop constraint if exists watches_watcher_id_token_key;
create unique index if not exists watches_watcher_chain_token_key on public.watches (watcher_id, chain, token);

-- Raw CoinGecko responses behind a reading.
alter table public.snapshots add column if not exists chain text not null default 'solana';
create index if not exists snapshots_chain_token_idx on public.snapshots (chain, token, fetched_at desc);

-- Bot replies: which chain the bot answered for (rate limits stay per chat).
alter table public.bot_replies add column if not exists chain text not null default 'solana';

-- Only the chains the app knows.
do $$
declare t text;
begin
  foreach t in array array['mints', 'seal_claims', 'witnesses', 'watches', 'snapshots', 'bot_replies'] loop
    if not exists (select 1 from pg_constraint where conname = t || '_chain_check') then
      execute format('alter table public.%I add constraint %I check (chain in (''solana'', ''base''))', t, t || '_chain_check');
    end if;
  end loop;
end $$;
