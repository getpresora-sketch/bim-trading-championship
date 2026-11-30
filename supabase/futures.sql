-- BIM Trading Championship — v2: crypto futures (long/short with leverage)
-- Run once in Supabase → SQL Editor after schema.sql.

create table if not exists public.futures_positions (
  id        bigint generated always as identity primary key,
  user_id   uuid not null references public.players (user_id) on delete cascade,
  symbol    text not null,
  side      text not null check (side in ('long','short')),
  qty       numeric(24,10) not null check (qty > 0),
  entry     numeric(20,6) not null check (entry > 0),
  leverage  integer not null check (leverage between 1 and 20),
  margin    numeric(16,2) not null check (margin > 0),
  liq_price numeric(20,6) not null,
  opened_at timestamptz not null default now()
);
create index if not exists futures_user_idx on public.futures_positions (user_id);
create index if not exists futures_symbol_idx on public.futures_positions (symbol);

alter table public.futures_positions enable row level security;
drop policy if exists "own futures" on public.futures_positions;
create policy "own futures" on public.futures_positions for select to authenticated using (user_id = auth.uid());
grant all on public.futures_positions to service_role;
grant select on public.futures_positions to authenticated;

-- Trade log now records spot and futures
alter table public.trades add column if not exists kind text not null default 'spot';
alter table public.trades add column if not exists pnl numeric(16,2);
alter table public.trades add column if not exists leverage integer;
alter table public.trades drop constraint if exists trades_side_check;
alter table public.trades add constraint trades_side_check
  check (side in ('buy','sell','long','short','close_long','close_short','liquidated'));

-- Open a position. Margin leaves the wallet; liquidation when the loss reaches 90% of margin.
create or replace function public.open_future(
  p_user uuid, p_symbol text, p_side text, p_margin numeric, p_leverage integer, p_price numeric
) returns numeric
language plpgsql security definer set search_path = public as $$
declare
  v_cash numeric;
  v_margin numeric := round(p_margin, 2);
  v_qty numeric;
  v_liq numeric;
begin
  if p_side not in ('long','short') then raise exception 'Side must be long or short'; end if;
  if p_leverage is null or p_leverage < 1 or p_leverage > 20 then raise exception 'Leverage must be 1x to 20x'; end if;
  if v_margin is null or v_margin < 100 then raise exception 'Minimum margin is ₹100'; end if;
  if p_price is null or p_price <= 0 then raise exception 'Invalid price'; end if;

  select cash into v_cash from players where user_id = p_user for update;
  if not found then raise exception 'Player not registered'; end if;
  if v_margin > v_cash then raise exception 'Not enough cash: need ₹%, have ₹%', v_margin, v_cash; end if;

  v_qty := v_margin * p_leverage / p_price;
  v_liq := case when p_side = 'long' then p_price * (1 - 0.9 / p_leverage)
                else p_price * (1 + 0.9 / p_leverage) end;

  update players set cash = cash - v_margin where user_id = p_user;
  insert into futures_positions (user_id, symbol, side, qty, entry, leverage, margin, liq_price)
    values (p_user, p_symbol, p_side, v_qty, p_price, p_leverage, v_margin, v_liq);
  insert into trades (user_id, symbol, side, qty, price, amount, kind, leverage)
    values (p_user, p_symbol, p_side, v_qty, p_price, v_margin, 'futures', p_leverage);

  return (select cash from players where user_id = p_user);
end $$;

-- Close a position at the current price. Payout = margin + PnL (never below zero).
create or replace function public.close_future(p_user uuid, p_id bigint, p_price numeric)
returns numeric
language plpgsql security definer set search_path = public as $$
declare
  v_pos futures_positions%rowtype;
  v_pnl numeric;
  v_payout numeric;
begin
  if p_price is null or p_price <= 0 then raise exception 'Invalid price'; end if;
  perform 1 from players where user_id = p_user for update;
  select * into v_pos from futures_positions where id = p_id and user_id = p_user for update;
  if not found then raise exception 'Position not found (it may have been liquidated)'; end if;

  v_pnl := v_pos.qty * (p_price - v_pos.entry) * (case when v_pos.side = 'long' then 1 else -1 end);
  v_payout := greatest(round(v_pos.margin + v_pnl, 2), 0);
  v_pnl := v_payout - v_pos.margin;

  update players set cash = cash + v_payout where user_id = p_user;
  delete from futures_positions where id = p_id;
  insert into trades (user_id, symbol, side, qty, price, amount, kind, pnl, leverage)
    values (p_user, v_pos.symbol, 'close_' || v_pos.side, v_pos.qty, p_price, v_payout, 'futures', v_pnl, v_pos.leverage);

  return (select cash from players where user_id = p_user);
end $$;

-- Liquidate every position whose liquidation price has been crossed. p_prices = {"BTC": 5400000, ...}
create or replace function public.liquidate_futures(p_prices jsonb)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_px numeric;
  n integer := 0;
begin
  for r in
    select * from futures_positions
    where p_prices ? symbol
      and ((side = 'long'  and (p_prices ->> symbol)::numeric <= liq_price)
        or (side = 'short' and (p_prices ->> symbol)::numeric >= liq_price))
    for update skip locked
  loop
    v_px := (p_prices ->> r.symbol)::numeric;
    delete from futures_positions where id = r.id;
    insert into trades (user_id, symbol, side, qty, price, amount, kind, pnl, leverage)
      values (r.user_id, r.symbol, 'liquidated', r.qty, v_px, 0, 'futures', -r.margin, r.leverage);
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.open_future(uuid, text, text, numeric, integer, numeric) from public, anon, authenticated;
revoke all on function public.close_future(uuid, bigint, numeric) from public, anon, authenticated;
revoke all on function public.liquidate_futures(jsonb) from public, anon, authenticated;
grant execute on function public.open_future(uuid, text, text, numeric, integer, numeric) to service_role;
grant execute on function public.close_future(uuid, bigint, numeric) to service_role;
grant execute on function public.liquidate_futures(jsonb) to service_role;
