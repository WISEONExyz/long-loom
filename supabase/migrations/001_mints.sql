  -- Kente Oracle schema. Run in the Supabase SQL editor (or `supabase db push`).

  -- One sealed cloth per token per UTC day per cluster.
  -- Lifecycle: pending (slot claimed) → sent (tx sent, signature stored) → minted (confirmed).
  -- A 'sent' row is NEVER deleted blindly: it is reconciled against the chain first,
  -- because a confirmation timeout often means the transaction actually landed.
  create table if not exists public.mints (
    id bigserial primary key,
    token text not null,
    date date not null,
    cluster text not null default 'devnet',
    status text not null default 'pending' check (status in ('pending', 'sent', 'minted')),
    asset text unique,
    signature text,
    owner text,
    source_hash text,
    created_at timestamptz not null default now(),
    sent_at timestamptz,
    unique (token, date, cluster)
  );
  create index if not exists mints_date_idx on public.mints (date, cluster);

  -- Rate limiting: one row per mint attempt, keyed by a salted hash of the IP (never the raw IP).
  create table if not exists public.mint_attempts (
    id bigserial primary key,
    ip_hash text not null,
    created_at timestamptz not null default now()
  );
  create index if not exists mint_attempts_ip_idx on public.mint_attempts (ip_hash, created_at);

  -- Raw CoinGecko responses behind each sealed recipe, so its source_hash can be verified.
  -- Private: CoinGecko data is not redistributed publicly.
  create table if not exists public.snapshots (
    source_hash text primary key,
    token text not null,
    fetched_at timestamptz not null,
    raw jsonb not null
  );

  -- Only the server (service role) writes. The public may read sealed cloths (the gallery) only.
  alter table public.mints enable row level security;
  alter table public.mint_attempts enable row level security;
  alter table public.snapshots enable row level security;
  create policy "public read sealed cloths" on public.mints for select using (status = 'minted');
