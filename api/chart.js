import { BY_SYM } from '../lib/assets.js';
import { send } from '../lib/server.js';

// GET /api/chart?sym=BTC&days=7  → { sym, days, points: [[ms, priceINR], ...] }
// Crypto only (CoinGecko). Cached per server instance and at Vercel's CDN.
const RANGES = { '1': 120000, '7': 600000, '30': 900000, '90': 1800000, '365': 3600000 };
const cache = new Map();

export default async function handler(req, res) {
  const sym = String(req.query?.sym || '').toUpperCase();
  const days = String(req.query?.days || '7');
  const a = BY_SYM[sym];
  if (!a || a.cls !== 'crypto') return send(res, 400, { error: 'Charts are available for crypto only' });
  if (!RANGES[days]) return send(res, 400, { error: 'days must be 1, 7, 30, 90 or 365' });
  const key = sym + ':' + days, ttl = RANGES[days];
  const hit = cache.get(key);
  if (hit && Date.now() - hit.ts < ttl) return send(res, 200, hit.data, Math.round(ttl / 1000));
  try {
    const k = process.env.COINGECKO_API_KEY;
    const r = await fetch(`https://api.coingecko.com/api/v3/coins/${a.cg}/market_chart?vs_currency=inr&days=${days}`, {
      headers: { Accept: 'application/json', ...(k ? { 'x-cg-demo-api-key': k } : {}) },
    });
    if (!r.ok) throw new Error('CoinGecko ' + r.status);
    const j = await r.json();
    const raw = j.prices || [];
    const step = Math.max(1, Math.ceil(raw.length / 160));
    const points = raw.filter((_, i) => i % step === 0 || i === raw.length - 1).map(([t, p]) => [t, Number(p.toPrecision(7))]);
    const data = { sym, days: Number(days), points };
    cache.set(key, { ts: Date.now(), data });
    send(res, 200, data, Math.round(ttl / 1000));
  } catch (e) {
    if (hit) return send(res, 200, hit.data, 60);
    send(res, 502, { error: 'Chart data unavailable right now (' + e.message + ')' });
  }
}
