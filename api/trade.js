import { admin, getUser, send, body } from '../lib/server.js';
import { BY_SYM } from '../lib/assets.js';
import { getPrices } from '../lib/prices.js';

// POST { symbol, side: 'buy'|'sell', qty }
// The price is always taken from the server's live feed, never from the browser.
export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  const user = await getUser(req);
  if (!user) return send(res, 401, { error: 'Please log in again' });

  const { symbol, side, qty: rawQty } = body(req);
  const asset = BY_SYM[symbol];
  if (!asset) return send(res, 400, { error: 'Unknown asset' });
  if (side !== 'buy' && side !== 'sell') return send(res, 400, { error: 'Side must be buy or sell' });

  let qty = Number(rawQty);
  if (!Number.isFinite(qty) || qty <= 0) return send(res, 400, { error: 'Enter a quantity above zero' });
  if (asset.cls === 'in') {
    if (!Number.isInteger(qty)) return send(res, 400, { error: 'NSE shares trade in whole numbers only' });
  } else {
    qty = Math.floor(qty * 1e6) / 1e6; // up to 6 decimals for crypto and US stocks
    if (qty <= 0) return send(res, 400, { error: 'Quantity too small' });
  }

  let q;
  try { q = (await getPrices(10000)).prices[symbol]; }
  catch { return send(res, 503, { error: 'Live prices are unavailable right now. Try again in a minute.' }); }
  if (!q || !(q.price > 0) || q.stale) return send(res, 503, { error: `No live price for ${symbol} right now. Try again shortly.` });
  if (!q.open) {
    const when = asset.cls === 'in' ? 'NSE hours (9:15 AM – 3:30 PM IST, Mon–Fri)' : 'US market hours (about 7:00 PM / 8:00 PM – 1:30 / 2:30 AM IST, Mon–Fri)';
    return send(res, 400, { error: `${symbol}'s market is closed. You can trade it during ${when}.` });
  }

  const price = Math.round(q.price * 1e6) / 1e6;
  const { data: cash, error } = await admin().rpc('execute_trade', { p_user: user.id, p_symbol: symbol, p_side: side, p_qty: qty, p_price: price });
  if (error) return send(res, 400, { error: error.message });
  send(res, 200, { ok: true, symbol, side, qty, price, amount: Math.round(qty * price * 100) / 100, cash: Number(cash) });
}
