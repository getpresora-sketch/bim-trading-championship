import { ASSETS } from '../lib/assets.js';
import { getPrices, debugLog } from '../lib/prices.js';
import { send } from '../lib/server.js';

export default async function handler(req, res) {
  try {
    const p = await getPrices(10000);
    send(res, 200, {
      ts: p.ts, usdinr: p.usdinr,
      ...(req.query?.debug ? { debug: debugLog } : {}),
      assets: ASSETS.map(a => ({ sym: a.sym, name: a.name, cls: a.cls, ...(p.prices[a.sym] || { price: null, open: false }) })),
    }, 10);
  } catch (e) {
    send(res, 502, { error: 'Price feed unavailable: ' + e.message });
  }
}
