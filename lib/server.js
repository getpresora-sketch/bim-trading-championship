import { createClient } from '@supabase/supabase-js';

let _admin;
export function admin() {
  if (!_admin) {
    const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
    if (!url || !key) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set in Vercel');
    _admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return _admin;
}

export const isBimEmail = e => typeof e === 'string' && /^[^@\s]+@bim\.edu$/i.test(e.trim());

// Returns the logged-in Supabase user, or null.
export async function getUser(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return null;
  const { data, error } = await admin().auth.getUser(token);
  if (error || !data?.user) return null;
  if (!isBimEmail(data.user.email)) return null;
  return data.user;
}

export function send(res, status, body, cacheSeconds = 0) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', cacheSeconds
    ? `public, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 2}`
    : 'no-store');
  res.status(status).send(JSON.stringify(body));
}

export function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}

// "aryanraj_43@bim.edu" → 43 ; null if the email has no batch suffix
export function batchFromEmail(email) {
  const m = /_(\d{2})@bim\.edu$/i.exec(email || '');
  return m ? Number(m[1]) : null;
}
