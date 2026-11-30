import { admin, getUser, send } from '../lib/server.js';

export default async function handler(req, res) {
  const user = await getUser(req);
  if (!user) return send(res, 401, { error: 'Please log in with your @bim.edu email' });
  const db = admin();
  const { data: player } = await db.from('players').select('roll,name,email,cash,created_at').eq('user_id', user.id).maybeSingle();
  if (!player) return send(res, 200, { registered: false, email: user.email });
  const [{ data: holdings }, { data: trades }] = await Promise.all([
    db.from('holdings').select('symbol,qty,avg_cost').eq('user_id', user.id),
    db.from('trades').select('symbol,side,qty,price,amount,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(100),
  ]);
  send(res, 200, {
    registered: true,
    player: { ...player, cash: Number(player.cash) },
    holdings: (holdings || []).map(h => ({ symbol: h.symbol, qty: Number(h.qty), avg_cost: Number(h.avg_cost) })),
    trades: (trades || []).map(t => ({ ...t, qty: Number(t.qty), price: Number(t.price), amount: Number(t.amount) })),
  });
}
