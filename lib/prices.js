import { ASSETS } from './assets.js';

// Live prices, all converted to INR.
//  - Crypto: CoinGecko (INR, 24x7). Falls back to Yahoo <COIN>-USD × USD/INR.
//  - Indian + US stocks: Yahoo Finance chart API. US prices converted with live USD/INR.
// Results are cached per server instance so a classroom of 200 people refreshing
// does not hammer the data providers.

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
let cache = { ts: 0, data: null, inflight: null };
const lastGood = {}; // sym -> last successful quote, used if a provider hiccups

async function fetchJSON(url, headers = {}, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json', ...headers }, signal: ctrl.signal });
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

export async function yahooQuote(symbol) {
  const path = `/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1m&range=1d`;
  let j;
  try { j = await fetchJSON('https://query1.finance.yahoo.com' + path); }
  catch { j = await fetchJSON('https://query2.finance.yahoo.com' + path); }
  const m = j?.chart?.result?.[0]?.meta;
  if (!m || !(m.regularMarketPrice > 0)) throw new Error('No Yahoo price for ' + symbol);
  const now = Date.now() / 1000;
  const reg = m.currentTradingPeriod?.regular;
  const inSession = reg ? now >= reg.start && now <= reg.end : false;
  const fresh = m.regularMarketTime ? now - m.regularMarketTime < 15 * 60 : false;
  const prev = m.chartPreviousClose ?? m.previousClose ?? null;
  return {
    price: m.regularMarketPrice,
    prevClose: prev,
    currency: m.currency,
    open: inSession && fresh, // false on weekends, holidays and outside market hours
    marketTime: m.regularMarketTime ? m.regularMarketTime * 1000 : null,
  };
}

async function coingecko(ids) {
  const key = process.env.COINGECKO_API_KEY;
  const url = `https://api.coingecko.com/api/v3/simple/price?ids=${ids.join(',')}&vs_currencies=inr&include_24hr_change=true&include_last_updated_at=true`;
  return fetchJSON(url, key ? { 'x-cg-demo-api-key': key } : {});
}

async function loadAll() {
  const now = Date.now();
  const out = {};
  const usdinrQ = await yahooQuote('INR=X').catch(() => null);
  const usdinr = usdinrQ?.price || lastGood.__USDINR || null;
  if (usdinrQ?.price) lastGood.__USDINR = usdinrQ.price;

  // Crypto
  const crypto = ASSETS.filter(a => a.cls === 'crypto');
  let cg = null;
  try { cg = await coingecko(crypto.map(a => a.cg)); } catch { cg = null; }
  await Promise.all(crypto.map(async a => {
    const c = cg?.[a.cg];
    if (c?.inr > 0) {
      out[a.sym] = { price: c.inr, change: c.inr_24h_change ?? null, open: true, src: 'coingecko', ts: now };
      return;
    }
    if (usdinr) {
      try {
        const q = await yahooQuote(a.yf);
        out[a.sym] = {
          price: q.price * usdinr,
          change: q.prevClose ? (q.price / q.prevClose - 1) * 100 : null,
          open: true, src: 'yahoo', ts: now,
        };
      } catch { /* handled below */ }
    }
  }));

  // Stocks
  const stocks = ASSETS.filter(a => a.cls !== 'crypto');
  await Promise.all(stocks.map(async a => {
    try {
      const q = await yahooQuote(a.yf);
      const fx = a.cls === 'us' ? usdinr : 1;
      if (!fx) throw new Error('No USD/INR rate');
      out[a.sym] = {
        price: q.price * fx,
        native: a.cls === 'us' ? q.price : undefined,
        change: q.prevClose ? (q.price / q.prevClose - 1) * 100 : null,
        open: q.open, src: 'yahoo', ts: now, marketTime: q.marketTime,
      };
    } catch { /* handled below */ }
  }));

  // Fill gaps with last good quote (marked stale; stale quotes can't be traded)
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
