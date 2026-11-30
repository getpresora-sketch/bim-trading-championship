import { ASSETS } from './assets.js';

// Liquidate positions whose liquidation price has been crossed, using fresh crypto prices.
// Runs at most every 10 s per server instance, on every API call that reads balances.
let last = 0;
export async function runLiquidations(db, prices, force = false) {
  if (!force && Date.now() - last < 10000) return 0;
  last = Date.now();
  const map = {};
  for (const a of ASSETS) {
    const q = prices[a.sym];
    if (a.cls === 'crypto' && q && q.price > 0 && !q.stale) map[a.sym] = q.price;
  }
  if (!Object.keys(map).length) return 0;
  const { data, error } = await db.rpc('liquidate_futures', { p_prices: map });
  if (error) { console.error('liquidate_futures', error.message); return 0; }
  return data || 0;
}

export function futuresEquity(pos, price) {
  const dir = pos.side === 'long' ? 1 : -1;
  const pnl = Number(pos.qty) * ((price ?? Number(pos.entry)) - Number(pos.entry)) * dir;
  return { pnl, equity: Math.max(Number(pos.margin) + pnl, 0) };
}
