import { ASSETS } from './assets.js';

// Live prices, all converted to INR.
//  - Crypto: CoinGecko (INR, 24x7). USD/INR backup comes from CoinGecko's USDT price.
//  - Stocks: Yahoo Finance batch quote (with cookie + crumb). If Yahoo refuses,
//    Yahoo chart API, then Google Finance pages as a last resort.
// Results are cached per server instance.

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
let cache = { ts: 0, data: null, inflight: null };
let stockCache = { ts: 0, yq: null, usdinr: null };
let yahooCooldownUntil = 0;
const STOCK_TTL = 60000;
const is429 = e => /\b429\b/.test(e?.message || '');
const lastGood = {};
export const debugLog = [];
const log = m => { debugLog.push(new Date().toISOString().slice(11, 19) + ' ' + m); if (debugLog.length > 40) debugLog.shift(); };

async function get(url, { headers = {}, timeoutMs = 8000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', ...headers }, signal: ctrl.signal, redirect: 'follow' });
  } finally { clearTimeout(t); }
}
async function getJSON(url, opts) {
  const r = await get(url, opts);
  if (!r.ok) throw new Error(`${r.status} ${url.slice(0, 80)}`);
  return r.json();
}

/* ---------- market hours (used when the source doesn't say) ---------- */
function zoned(tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  return { wd: p.weekday, mins: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}
export function hoursOpen(cls) {
  if (cls === 'crypto') return true;
  const { wd, mins } = zoned(cls === 'in' ? 'Asia/Kolkata' : 'America/New_York');
  if (wd === 'Sat' || wd === 'Sun') return false;
  return cls === 'in' ? mins >= 555 && mins < 930 : mins >= 570 && mins < 960;
}

/* ---------- Yahoo batch quote with crumb ---------- */
let yAuth = { cookie: null, crumb: null, ts: 0 };
async function yahooAuth(force) {
  if (!force && yAuth.crumb && Date.now() - yAuth.ts < 6 * 3600e3) return yAuth;
  const r1 = await get('https://fc.yahoo.com/', { headers: { Accept: 'text/html' } });
  const sc = typeof r1.headers.getSetCookie === 'function' ? r1.headers.getSetCookie() : [r1.headers.get('set-cookie')].filter(Boolean);
  const cookie = sc.map(c => c.split(';')[0]).join('; ');
  if (!cookie) throw new Error('Yahoo gave no cookie');
  const r2 = await get('https://query2.finance.yahoo.com/v1/test/getcrumb', { headers: { Cookie: cookie } });
  const crumb = (await r2.text()).trim();
  if (!r2.ok || !crumb || crumb.length > 40 || crumb.includes('<')) throw new Error('Yahoo crumb failed ' + r2.status);
  yAuth = { cookie, crumb, ts: Date.now() };
  return yAuth;
}
async function yahooBatch(symbols) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const a = await yahooAuth(attempt > 0);
    const url = `https://query2.finance.yahoo.com/v7/finance/quote?symbols=${symbols.map(encodeURIComponent).join(',')}&crumb=${encodeURIComponent(a.crumb)}`;
    const r = await get(url, { headers: { Cookie: a.cookie, Accept: 'application/json' } });
    if (r.status === 401 || r.status === 403) continue;
    if (!r.ok) throw new Error('Yahoo quote ' + r.status);
    const j = await r.json();
    const out = {};
    for (const q of j?.quoteResponse?.result || []) {
      if (!(q.regularMarketPrice > 0)) continue;
      const fresh = q.regularMarketTime ? Date.now() / 1000 - q.regularMarketTime < 15 * 60 : false;
      out[q.symbol] = {
        price: q.regularMarketPrice,
        prevClose: q.regularMarketPreviousClose ?? null,
        open: q.marketState === 'REGULAR' && fresh,
        marketTime: q.regularMarketTime ? q.regularMarketTime * 1000 : null,
      };
    }
    return out;
  }
  throw new Error('Yahoo quote unauthorised');
}


/* ---------- Yahoo spark: many symbols per request, no crumb ---------- */
async function yahooSpark(symbols, clsOf) {
  const out = {};
  for (let i = 0; i < symbols.length; i += 20) {
    const chunk = symbols.slice(i, i + 20);
    const path = `/v8/finance/spark?symbols=${chunk.map(encodeURIComponent).join(',')}&range=1d&interval=5m`;
    let j;
    try { j = await getJSON('https://query1.finance.yahoo.com' + path); }
    catch (e) { j = await getJSON('https://query2.finance.yahoo.com' + path); }
    const now = Date.now() / 1000;
    const entries = j?.spark?.result
      ? j.spark.result.map(r => [r.symbol, r.response?.[0]])
      : Object.entries(j || {});
    for (const [sym, d] of entries) {
      if (!d) continue;
      const meta = d.meta || {};
      const closes = d.close || d.indicators?.quote?.[0]?.close || [];
      const ts = d.timestamp || [];
      let price = meta.regularMarketPrice, t = meta.regularMarketTime;
      if (!(price > 0)) {
        for (let k = closes.length - 1; k >= 0; k--) if (closes[k] > 0) { price = closes[k]; t = ts[k]; break; }
      }
      if (!(price > 0)) continue;
      const fresh = t ? now - t < 15 * 60 : false;
      const reg = meta.currentTradingPeriod?.regular;
      const inSession = reg ? now >= reg.start && now <= reg.end : hoursOpen(clsOf(sym));
      out[sym] = {
        price,
        prevClose: meta.chartPreviousClose ?? d.chartPreviousClose ?? d.previousClose ?? null,
        open: inSession && fresh,
        marketTime: t ? t * 1000 : null,
      };
    }
  }
  return out;
}

async function pool(items, n, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(n, queue.length) }, async () => {
    while (queue.length) await fn(queue.shift());
  }));
}

/* ---------- Yahoo chart (single symbol) ---------- */
export async function yahooChart(symbol) {
  const path = `/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1m&range=1d`;
  let j;
  try { j = await getJSON('https://query1.finance.yahoo.com' + path); }
  catch { j = await getJSON('https://query2.finance.yahoo.com' + path); }
  const m = j?.chart?.result?.[0]?.meta;
  if (!m || !(m.regularMarketPrice > 0)) throw new Error('No Yahoo chart price for ' + symbol);
  const now = Date.now() / 1000;
  const reg = m.currentTradingPeriod?.regular;
  const inSession = reg ? now >= reg.start && now <= reg.end : false;
  const fresh = m.regularMarketTime ? now - m.regularMarketTime < 15 * 60 : false;
  return { price: m.regularMarketPrice, prevClose: m.chartPreviousClose ?? m.previousClose ?? null, open: inSession && fresh, marketTime: m.regularMarketTime ? m.regularMarketTime * 1000 : null };
}

/* ---------- Google Finance page (last resort) ---------- */
function googleCode(a) {
  if (a.cls === 'in') return `${a.sym}:NSE`;
  return `${a.sym}:NASDAQ`;
}
async function googleQuote(code) {
  const r = await get(`https://www.google.com/finance/quote/${encodeURIComponent(code)}?hl=en`, { headers: { Accept: 'text/html', Cookie: 'CONSENT=YES+1' }, timeoutMs: 10000 });
  if (!r.ok) throw new Error('Google ' + r.status + ' ' + code);
  const html = await r.text();
  const m = html.match(/class="zhtAvb">[\s\S]{0,200}?jsname="Pdsbrc"[^>]*><span>[^\d<]*([\d,]+\.?\d*)<\/span>([\s\S]{0,600})/)
    || html.match(/data-last-price="([\d.]+)"()/);
  if (!m) throw new Error('Google: no price for ' + code + ' [' + (html.match(/<title>([^<]{0,60})/)?.[1] || '') + ']');
  const price = Number(m[1].replace(/,/g, ''));
  const pm = (m[2] || '').match(/>\s*([+\-−]?\d+(?:\.\d+)?)%\s*</);
  let pct = pm ? Number(pm[1].replace('−', '-')) : NaN;
  if (Number.isFinite(pct) && pct > 0 && /arrow_downward/.test((m[2] || '').slice(0, pm.index))) pct = -pct;
  return { price, prevClose: Number.isFinite(pct) ? price / (1 + pct / 100) : null };
}

/* ---------- CoinGecko ---------- */
async function coingecko(ids) {
  const key = process.env.COINGECKO_API_KEY;
  const url = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=inr&ids=${ids.join(',')}&sparkline=true&price_change_percentage=24h&per_page=50`;
  const list = await getJSON(url, { headers: key ? { 'x-cg-demo-api-key': key, Accept: 'application/json' } : { Accept: 'application/json' } });
  const out = {};
  for (const c of list || []) {
    const sp = c.sparkline_in_7d?.price || [];
    const step = Math.max(1, Math.floor(sp.length / 40));
    out[c.id] = {
      inr: c.current_price,
      inr_24h_change: c.price_change_percentage_24h ?? null,
      image: c.image || null,
      spark: sp.filter((_, i) => i % step === 0).map(v => Number(v.toPrecision(6))),
    };
  }
  return out;
}
export const cryptoLogos = {};

/* ---------- assemble ---------- */
async function loadAll() {
  const now = Date.now();
  const out = {};
  const crypto = ASSETS.filter(a => a.cls === 'crypto');
  const stocks = ASSETS.filter(a => a.cls !== 'crypto');

  // 1. Crypto + USDT (≈ USD/INR) in one CoinGecko call
  let cg = null;
  try { cg = await coingecko([...crypto.map(a => a.cg), 'tether']); } catch (e) { log('coingecko: ' + e.message); }
  for (const a of crypto) {
    const c = cg?.[a.cg];
    if (c?.image) cryptoLogos[a.sym] = c.image;
    if (c?.inr > 0) out[a.sym] = { price: c.inr, change: c.inr_24h_change ?? null, open: true, src: 'coingecko', ts: now, spark: c.spark };
  }

  // 2. Stocks + USD/INR (refreshed at most once a minute; Yahoo gets a cooldown after a 429)
  const ySyms = [...stocks.map(a => a.yf), 'INR=X'];
  const clsOf = s => (s === 'INR=X' ? 'in' : (stocks.find(a => a.yf === s)?.cls || 'in'));
  let yq = {};
  const stockFresh = stockCache.yq && now - stockCache.ts < STOCK_TTL;
  if (stockFresh) {
    yq = { ...stockCache.yq };
  } else if (now < yahooCooldownUntil) {
    log('yahoo: cooling down');
  } else {
    try { yq = await yahooSpark(ySyms, clsOf); }
    catch (e) { log('yahoo spark: ' + e.message); if (is429(e)) yahooCooldownUntil = now + 90000; }
    let missing = ySyms.filter(s => !yq[s]);
    if (missing.length && now >= yahooCooldownUntil) {
      try { Object.assign(yq, await yahooBatch(missing)); }
      catch (e) { log('yahoo batch: ' + e.message); if (is429(e)) yahooCooldownUntil = now + 90000; }
    }
    missing = ySyms.filter(s => !yq[s]);
    if (missing.length && missing.length <= 8 && now >= yahooCooldownUntil) {
      await pool(missing, 2, async s => {
        if (Date.now() < yahooCooldownUntil) return;
        try { yq[s] = await yahooChart(s); }
        catch (e) { log('yahoo chart: ' + e.message); if (is429(e)) yahooCooldownUntil = Date.now() + 90000; }
      });
    }
  }
  let usdinr = yq['INR=X']?.price || null;
  if (!usdinr) {
    try { usdinr = (await googleQuote('USD-INR')).price; } catch (e) { log('google fx: ' + e.message); }
  }
  if (!usdinr && cg?.tether?.inr > 0) usdinr = cg.tether.inr;
  if (usdinr) lastGood.__USDINR = usdinr; else usdinr = lastGood.__USDINR || null;

  const stillMissing = stockFresh ? [] : stocks.filter(a => !yq[a.yf]);
  if (stillMissing.length) {
    let firstErr = true;
    await pool(stillMissing, 10, async a => {
      try {
        const g = await googleQuote(googleCode(a));
        yq[a.yf] = { ...g, open: hoursOpen(a.cls), src: 'google' };
      } catch (e) { if (firstErr) { firstErr = false; log('google: ' + e.message); } }
    });
  }

  if (!stockFresh && Object.keys(yq).length) stockCache = { ts: now, yq: { ...(stockCache.yq || {}), ...yq } };

  for (const a of stocks) {
    const q = yq[a.yf];
    if (!q) continue;
    const fx = a.cls === 'us' ? usdinr : 1;
    if (!fx) continue;
    out[a.sym] = {
      price: q.price * fx,
      native: a.cls === 'us' ? q.price : undefined,
      change: q.prevClose ? (q.price / q.prevClose - 1) * 100 : null,
      open: !!q.open, src: q.src || 'yahoo', ts: now, marketTime: q.marketTime ?? null,
    };
  }

  // Crypto fallback via Yahoo if CoinGecko failed
  if (usdinr) {
    await Promise.all(crypto.filter(a => !out[a.sym]).map(async a => {
      try {
        const q = await yahooChart(a.yf);
        out[a.sym] = { price: q.price * usdinr, change: q.prevClose ? (q.price / q.prevClose - 1) * 100 : null, open: true, src: 'yahoo', ts: now };
      } catch { /* stays missing */ }
    }));
  }

  const data = {};
  for (const a of ASSETS) {
    if (out[a.sym]) { lastGood[a.sym] = out[a.sym]; data[a.sym] = out[a.sym]; }
    else if (lastGood[a.sym]) data[a.sym] = { ...lastGood[a.sym], stale: true, open: false };
    else data[a.sym] = null;
  }
  return { ts: now, usdinr, prices: data };
}

export async function getPrices(maxAgeMs = 15000) {
  if (cache.data && Date.now() - cache.ts < maxAgeMs) return cache.data;
  if (!cache.inflight) {
    cache.inflight = loadAll()
      .then(d => { cache = { ts: d.ts, data: d, inflight: null }; return d; })
      .catch(e => { cache.inflight = null; throw e; });
  }
  return cache.inflight;
}
