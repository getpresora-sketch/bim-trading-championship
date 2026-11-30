-- BIM Trading Championship — database schema
-- Run this whole file once in Supabase → SQL Editor, then run roster_seed.sql.

-- 1. Roster: roll number → name (from the BIM batch lists)
create table if not exists public.roster (
  roll  integer primary key,
  name  text    not null,
  batch integer not null
);

-- 2. Players: one row per registered student
create table if not exists public.players (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text not null unique,
  roll       integer not null unique references public.roster (roll),
  name       text not null,
  cash       numeric(16,2) not null default 1000000 check (cash >= 0),
  created_at timestamptz not null default now()
);

-- 3. Holdings: current positions
create table if not exists public.holdings (
  user_id  uuid not null references public.players (user_id) on delete cascade,
  symbol   text not null,
  qty      numeric(24,8) not null check (qty > 0),
  avg_cost numeric(20,6) not null,
  primary key (user_id, symbol)
);

-- 4. Trades: full history
create table if not exists public.trades (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.players (user_id) on delete cascade,
  symbol     text not null,
  side       text not null check (side in ('buy','sell')),
  qty        numeric(24,8) not null check (qty > 0),
  price      numeric(20,6) not null check (price > 0),
  amount     numeric(16,2) not null,
  created_at timestamptz not null default now()
);
create index if not exists trades_user_idx on public.trades (user_id, created_at desc);

-- Row level security: the browser can only read its own rows and can never write.
-- All writes go through the Vercel API using the service-role key.
alter table public.roster   enable row level security;
alter table public.players  enable row level security;
alter table public.holdings enable row level security;
alter table public.trades   enable row level security;

drop policy if exists "own player"   on public.players;
drop policy if exists "own holdings" on public.holdings;
drop policy if exists "own trades"   on public.trades;
create policy "own player"   on public.players  for select to authenticated using (user_id = auth.uid());
create policy "own holdings" on public.holdings for select to authenticated using (user_id = auth.uid());
create policy "own trades"   on public.trades   for select to authenticated using (user_id = auth.uid());

-- Only @bim.edu addresses can create an account at all.
create or replace function public.enforce_bim_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is null or lower(new.email) not like '%@bim.edu' then
    raise exception 'Only @bim.edu email addresses can join the BIM Trading Championship';
  end if;
  return new;
end $$;

drop trigger if exists enforce_bim_email on auth.users;
create trigger enforce_bim_email before insert on auth.users
  for each row execute function public.enforce_bim_email();

-- Atomic spot trade. Price is fixed by the server, never by the browser.
create or replace function public.execute_trade(
  p_user uuid, p_symbol text, p_side text, p_qty numeric, p_price numeric
) returns numeric
language plpgsql security definer set search_path = public as $$
declare
  v_cash numeric;
  v_amt  numeric := round(p_qty * p_price, 2);
  v_held numeric;
  v_avg  numeric;
begin
  if p_qty is null or p_qty <= 0 then raise exception 'Quantity must be positive'; end if;
  if p_price is null or p_price <= 0 then raise exception 'Invalid price'; end if;
  if v_amt <= 0 then raise exception 'Order value too small'; end if;

  select cash into v_cash from players where user_id = p_user for update;
  if not found then raise exception 'Player not registered'; end if;

  if p_side = 'buy' then
    if v_amt > v_cash then
      raise exception 'Not enough cash: need ₹%, have ₹%', v_amt, v_cash;
    end if;
    update players set cash = cash - v_amt where user_id = p_user;
    insert into holdings (user_id, symbol, qty, avg_cost)
      values (p_user, p_symbol, p_qty, p_price)
    on conflict (user_id, symbol) do update
      set avg_cost = (holdings.qty * holdings.avg_cost + excluded.qty * excluded.avg_cost)
                     / (holdings.qty + excluded.qty),
          qty      = holdings.qty + excluded.qty;
  elsif p_side = 'sell' then
    select qty, avg_cost into v_held, v_avg from holdings
      where user_id = p_user and symbol = p_symbol for update;
    if v_held is null or v_held < p_qty then
      raise exception 'You only hold % %', trim_scale(coalesce(v_held, 0)), p_symbol;
    end if;
    update players set cash = cash + v_amt where user_id = p_user;
    if v_held - p_qty <= 0.00000001 then
      delete from holdings where user_id = p_user and symbol = p_symbol;
    else
      update holdings set qty = qty - p_qty where user_id = p_user and symbol = p_symbol;
    end if;
  else
    raise exception 'Side must be buy or sell';
  end if;

  insert into trades (user_id, symbol, side, qty, price, amount)
    values (p_user, p_symbol, p_side, p_qty, p_price, v_amt);

  return (select cash from players where user_id = p_user);
end $$;

revoke all on function public.execute_trade(uuid, text, text, numeric, numeric) from public, anon, authenticated;
grant execute on function public.execute_trade(uuid, text, text, numeric, numeric) to service_role;

-- Table access for the API (service role) and read-own for logged-in users
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant select on public.players, public.holdings, public.trades to authenticated;
