import { admin, getUser, send } from '../lib/server.js';
import { STARTING_CASH } from '../lib/assets.js';
import { getPrices } from '../lib/prices.js';

let lbCache = { ts: 0, rows: null };

export async function buildLeaderboard(db, prices) {
  const [{ data: players, error: e1 }, { data: holdings, error: e2 }] = await Promise.all([
    db.from('players').select('user_id,roll,name,cash'),
    db.from('holdings').select('user_id,symbol,qty,avg_cost'),
  ]);
  if (e1 || e2) throw new Error((e1 || e2).message);
  const byUser = {};
  for (const h of holdings || []) (byUser[h.user_id] ||= []).push(h);
  const rows = (players || []).map(p => {
    let invested = 0;
    for (const h of byUser[p.user_id] || []) {
      const px = prices[h.symbol]?.price ?? Number(h.avg_cost);
      invested += Number(h.qty) * px;
    }
    const value = Number(p.cash) + invested;
    return { user_id: p.user_id, roll: p.roll, name: p.name, value, pnl: value - STARTING_CASH, pnlPct: (value / STARTING_CASH - 1) * 100 };
  });
  rows.sort((a, b) => b.value - a.value || a.roll - b.roll);
  rows.forEach((r, i) => { r.rank = i + 1; });
  return rows;
}

export default async function handler(req, res) {
  try {
    if (!lbCache.rows || Date.now() - lbCache.ts > 15000) {
      const p = await getPrices(15000);
      lbCache = { ts: Date.now(), rows: await buildLeaderboard(admin(), p.prices) };
    }
    const rows = lbCache.rows;
    const user = await getUser(req).catch(() => null);
    const me = user ? rows.find(r => r.user_id === user.id) : null;
    const strip = ({ user_id, ...r }) => r;
    send(res, 200, {
      ts: lbCache.ts,
      players: rows.length,
      top: rows.slice(0, 10).map(strip),
      me: me ? strip(me) : null,
    });
  } catch (e) {
    send(res, 500, { error: e.message });
  }
}
