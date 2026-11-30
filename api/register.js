import { admin, getUser, send, body, batchFromEmail } from '../lib/server.js';
import { STARTING_CASH } from '../lib/assets.js';

// POST { roll, confirm }  — confirm:false looks up the name, confirm:true creates the wallet.
export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  const user = await getUser(req);
  if (!user) return send(res, 401, { error: 'Please log in with your @bim.edu email' });

  const { roll: rawRoll, confirm } = body(req);
  const roll = Number(String(rawRoll ?? '').trim());
  if (!Number.isInteger(roll) || roll < 10000 || roll > 99999) return send(res, 400, { error: 'Enter your 5-digit roll number, e.g. 43007' });

  const db = admin();
  const { data: r } = await db.from('roster').select('roll,name,batch').eq('roll', roll).maybeSingle();
  if (!r) return send(res, 404, { error: `Roll number ${roll} is not on the BIM roster` });

  const emailBatch = batchFromEmail(user.email);
  if (emailBatch && emailBatch !== r.batch) {
    return send(res, 400, { error: `Your email is batch ${emailBatch} but roll ${roll} is batch ${r.batch}. Check your roll number.` });
  }

  const { data: taken } = await db.from('players').select('user_id').eq('roll', roll).maybeSingle();
  if (taken && taken.user_id !== user.id) return send(res, 409, { error: `Roll ${roll} is already registered. If this is you, contact the organisers.` });

  if (!confirm) return send(res, 200, { roll: r.roll, name: r.name, batch: r.batch });

  const { data: existing } = await db.from('players').select('user_id').eq('user_id', user.id).maybeSingle();
  if (existing) return send(res, 200, { ok: true });
  const { error } = await db.from('players').insert({ user_id: user.id, email: user.email.toLowerCase(), roll: r.roll, name: r.name, cash: STARTING_CASH });
  if (error) return send(res, 409, { error: error.code === '23505' ? 'This roll number or email is already registered' : error.message });
  send(res, 200, { ok: true, name: r.name });
}
