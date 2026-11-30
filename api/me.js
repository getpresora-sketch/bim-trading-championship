import { admin, getUser, send } from '../lib/server.js';
import { getPrices } from '../lib/prices.js';
import { runLiquidations } from '../lib/futures.js';

export default async function handler(req, res) {
  const user = await getUser(req);
  if (!user) return send(res, 401, { error: 'Please log in with your @bim.edu email' });
  const db = admin();
  const { data: player } = await db.from('players').select('roll,name,email,cash,created_at').eq('user_id', user.id).maybeSingle();
  if (!player) return send(res, 200, { registered: false, email: user.email });
  try { await runLiquidations(db, (await getPrices(15000)).prices); } catch { /* prices down: skip */ }
  const [{ data: holdings }, { data: trades }, { data: futures }] = await Promise.all([
    db.from('holdings').select('symbol,qty,avg_cost').eq('user_id', user.id),
    db.from('trades').select('symbol,side,qty,price,amount,kind,pnl,leverage,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(150),
    db.from('futures_positions').select('id,symbol,side,qty,entry,leverage,margin,liq_price,opened_at').eq('user_id', user.id).order('opened_at', { ascending: false }),
  ]);
  const { data: fresh } = await db.from('players').select('cash').eq('user_id', user.id).maybeSingle();
  if (fresh) player.cash = fresh.cash;
  send(res, 200, {
    registered: true,
    player: { ...player, cash: Number(player.cash) },
    holdings: (holdings || []).map(h => ({ symbol: h.symbol, qty: Number(h.qty), avg_cost: Number(h.avg_cost) })),
    trades: (trades || []).map(t => ({ ...t, qty: Number(t.qty), price: Number(t.price), amount: Number(t.amount), pnl: t.pnl == null ? null : Number(t.pnl) })),
    futures: (futures || []).map(f => ({ ...f, qty: Number(f.qty), entry: Number(f.entry), margin: Number(f.margin), liq_price: Number(f.liq_price) })),
  });
}
