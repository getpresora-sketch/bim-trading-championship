// The tradable universe. Edit here to change the list.
// cls: 'crypto' (24x7, CoinGecko, INR), 'in' (NSE, Yahoo, INR), 'us' (NASDAQ, Yahoo, USD → INR)

export const STARTING_CASH = 1000000; // ₹10 lakh

export const ASSETS = [
  // Top 10 crypto by market cap (stablecoins left out — they don't move)
  { sym: 'BTC',  name: 'Bitcoin',   cls: 'crypto', cg: 'bitcoin',     yf: 'BTC-USD' },
  { sym: 'ETH',  name: 'Ethereum',  cls: 'crypto', cg: 'ethereum',    yf: 'ETH-USD' },
  { sym: 'XRP',  name: 'XRP',       cls: 'crypto', cg: 'ripple',      yf: 'XRP-USD' },
  { sym: 'BNB',  name: 'BNB',       cls: 'crypto', cg: 'binancecoin', yf: 'BNB-USD' },
  { sym: 'SOL',  name: 'Solana',    cls: 'crypto', cg: 'solana',      yf: 'SOL-USD' },
  { sym: 'DOGE', name: 'Dogecoin',  cls: 'crypto', cg: 'dogecoin',    yf: 'DOGE-USD' },
  { sym: 'TRX',  name: 'TRON',      cls: 'crypto', cg: 'tron',        yf: 'TRX-USD' },
  { sym: 'ADA',  name: 'Cardano',   cls: 'crypto', cg: 'cardano',     yf: 'ADA-USD' },
  { sym: 'LINK', name: 'Chainlink', cls: 'crypto', cg: 'chainlink',   yf: 'LINK-USD' },
  { sym: 'AVAX', name: 'Avalanche', cls: 'crypto', cg: 'avalanche-2', yf: 'AVAX-USD' },

  // Top Indian companies (NSE)
  { sym: 'RELIANCE', domain: 'ril.com',   name: 'Reliance Industries',  cls: 'in', yf: 'RELIANCE.NS' },
  { sym: 'HDFCBANK', domain: 'hdfcbank.com',   name: 'HDFC Bank',            cls: 'in', yf: 'HDFCBANK.NS' },
  { sym: 'TCS', domain: 'tcs.com',        name: 'Tata Consultancy',     cls: 'in', yf: 'TCS.NS' },
  { sym: 'BHARTIARTL', domain: 'airtel.in', name: 'Bharti Airtel',        cls: 'in', yf: 'BHARTIARTL.NS' },
  { sym: 'ICICIBANK', domain: 'icicibank.com',  name: 'ICICI Bank',           cls: 'in', yf: 'ICICIBANK.NS' },
  { sym: 'SBIN', domain: 'sbi.co.in',       name: 'State Bank of India',  cls: 'in', yf: 'SBIN.NS' },
  { sym: 'INFY', domain: 'infosys.com',       name: 'Infosys',              cls: 'in', yf: 'INFY.NS' },
  { sym: 'BAJFINANCE', domain: 'bajajfinserv.in', name: 'Bajaj Finance',        cls: 'in', yf: 'BAJFINANCE.NS' },
  { sym: 'HINDUNILVR', domain: 'hul.co.in', name: 'Hindustan Unilever',   cls: 'in', yf: 'HINDUNILVR.NS' },
  { sym: 'ITC', domain: 'itcportal.com',        name: 'ITC',                  cls: 'in', yf: 'ITC.NS' },
  { sym: 'LT', domain: 'larsentoubro.com',         name: 'Larsen & Toubro',      cls: 'in', yf: 'LT.NS' },
  { sym: 'KOTAKBANK', domain: 'kotak.com',  name: 'Kotak Mahindra Bank',  cls: 'in', yf: 'KOTAKBANK.NS' },
  { sym: 'HCLTECH', domain: 'hcltech.com',    name: 'HCL Technologies',     cls: 'in', yf: 'HCLTECH.NS' },
  { sym: 'SUNPHARMA', domain: 'sunpharma.com',  name: 'Sun Pharma',           cls: 'in', yf: 'SUNPHARMA.NS' },
  { sym: 'MARUTI', domain: 'marutisuzuki.com',     name: 'Maruti Suzuki',        cls: 'in', yf: 'MARUTI.NS' },
  { sym: 'M&M', domain: 'mahindra.com',        name: 'Mahindra & Mahindra',  cls: 'in', yf: 'M&M.NS' },
  { sym: 'AXISBANK', domain: 'axisbank.com',   name: 'Axis Bank',            cls: 'in', yf: 'AXISBANK.NS' },
  { sym: 'ULTRACEMCO', domain: 'ultratechcement.com', name: 'UltraTech Cement',     cls: 'in', yf: 'ULTRACEMCO.NS' },
  { sym: 'NTPC', domain: 'ntpc.co.in',       name: 'NTPC',                 cls: 'in', yf: 'NTPC.NS' },
  { sym: 'TITAN', domain: 'titancompany.in',      name: 'Titan Company',        cls: 'in', yf: 'TITAN.NS' },
  { sym: 'TATASTEEL',  domain: 'tatasteel.com',        name: 'Tata Steel',            cls: 'in', yf: 'TATASTEEL.NS' },
  { sym: 'ADANIENT',   domain: 'adanienterprises.com', name: 'Adani Enterprises',     cls: 'in', yf: 'ADANIENT.NS' },
  { sym: 'WIPRO',      domain: 'wipro.com',            name: 'Wipro',                 cls: 'in', yf: 'WIPRO.NS' },
  { sym: 'ASIANPAINT', domain: 'asianpaints.com',      name: 'Asian Paints',          cls: 'in', yf: 'ASIANPAINT.NS' },
  { sym: 'ONGC',       domain: 'ongcindia.com',        name: 'ONGC',                  cls: 'in', yf: 'ONGC.NS' },
  { sym: 'COALINDIA',  domain: 'coalindia.in',         name: 'Coal India',            cls: 'in', yf: 'COALINDIA.NS' },
  { sym: 'JSWSTEEL',   domain: 'jsw.in',               name: 'JSW Steel',             cls: 'in', yf: 'JSWSTEEL.NS' },
  { sym: 'HAL',        domain: 'hal-india.co.in',      name: 'Hindustan Aeronautics', cls: 'in', yf: 'HAL.NS' },
  { sym: 'POWERGRID',  domain: 'powergrid.in',         name: 'Power Grid',            cls: 'in', yf: 'POWERGRID.NS' },
  { sym: 'ETERNAL',    domain: 'zomato.com',           name: 'Eternal (Zomato)',      cls: 'in', yf: 'ETERNAL.NS' },

  // Top US stocks
  { sym: 'NVDA', domain: 'nvidia.com',  name: 'NVIDIA',    cls: 'us', yf: 'NVDA' },
  { sym: 'AAPL', domain: 'apple.com',  name: 'Apple',     cls: 'us', yf: 'AAPL' },
  { sym: 'MSFT', domain: 'microsoft.com',  name: 'Microsoft', cls: 'us', yf: 'MSFT' },
  { sym: 'GOOGL', domain: 'google.com', name: 'Alphabet',  cls: 'us', yf: 'GOOGL' },
  { sym: 'TSLA', domain: 'tesla.com',  name: 'Tesla',     cls: 'us', yf: 'TSLA' },
  { sym: 'AMZN', domain: 'amazon.com',   name: 'Amazon',    cls: 'us', yf: 'AMZN' },
  { sym: 'META', domain: 'meta.com',     name: 'Meta',      cls: 'us', yf: 'META' },
  { sym: 'AVGO', domain: 'broadcom.com', name: 'Broadcom',  cls: 'us', yf: 'AVGO' },
  { sym: 'NFLX', domain: 'netflix.com',  name: 'Netflix',   cls: 'us', yf: 'NFLX' },
  { sym: 'AMD',  domain: 'amd.com',      name: 'AMD',       cls: 'us', yf: 'AMD' },
];

export const MAX_LEVERAGE = 20;
export const LEVERAGES = [2, 5, 10, 20];

export const BY_SYM = Object.fromEntries(ASSETS.map(a => [a.sym, a]));
