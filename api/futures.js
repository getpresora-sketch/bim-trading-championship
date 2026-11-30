import { admin, getUser, send, body } from '../lib/server.js';
import { BY_SYM, LEVERAGES } from '../lib/assets.js';
import { getPrices } from '../lib/prices.js';
import { runLiquidations } from '../lib/futures.js';

// POST { action:'open', symbol, side:'long'|'short', margin, leverage }  or  { action:'close', id }
export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  const user = await getUser(req);
  if (!user) return send(res, 401, { error: 'Please log in again' });
  const b = body(req);
  const db = admin();

  let p;
  try { p = await getPrices(10000); }
  catch { return send(res, 503, { error: 'Live prices are unavailable right now. Try again in a minute.' }); }
  await runLiquidations(db, p.prices, true);

  if (b.action === 'open') {
    const asset = BY_SYM[b.symbol];
    if (!asset || asset.cls !== 'crypto') return send(res, 400, { error: 'Futures are available on crypto only' });
    if (b.side !== 'long' && b.side !== 'short') return send(res, 400, { error: 'Choose Long or Short' });
    const lev = Number(b.leverage);
    if (!LEVERAGES.includes(lev)) return send(res, 400, { error: 'Leverage must be ' + LEVERAGES.join('×, ') + '×' });
    const margin = Math.floor(Number(b.margin) * 100) / 100;
    if (!(margin >= 100)) return send(res, 400, { error: 'Minimum margin is ₹100' });
    const q = p.prices[b.symbol];
    if (!q || !(q.price > 0) || q.stale) return send(res, 503, { error: 'No live price for ' + b.symbol + ' right now' });
    const { data, error } = await db.rpc('open_future', { p_user: user.id, p_symbol: b.symbol, p_side: b.side, p_margin: margin, p_leverage: lev, p_price: q.price });
    if (error) return send(res, 400, { error: error.message });
    return send(res, 200, { ok: true, action: 'open', symbol: b.symbol, side: b.side, margin, leverage: lev, price: q.price, cash: Number(data) });
  }

  if (b.action === 'close') {
    const id = Number(b.id);
    const { data: pos } = await db.from('futures_positions').select('symbol,side,margin,entry,qty').eq('id', id).eq('user_id', user.id).maybeSingle();
    if (!pos) return send(res, 404, { error: 'Position not found. It may have been liquidated.' });
    const q = p.prices[pos.symbol];
    if (!q || !(q.price > 0) || q.stale) return send(res, 503, { error: 'No live price for ' + pos.symbol + ' right now' });
    const { data, error } = await db.rpc('close_future', { p_user: user.id, p_id: id, p_price: q.price });
    if (error) return send(res, 400, { error: error.message });
    const dir = pos.side === 'long' ? 1 : -1;
    const pnl = Math.max(Number(pos.qty) * (q.price - Number(pos.entry)) * dir, -Number(pos.margin));
    return send(res, 200, { ok: true, action: 'close', symbol: pos.symbol, side: pos.side, price: q.price, pnl, cash: Number(data) });
  }

  send(res, 400, { error: 'Unknown action' });
}
