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

  // Top 20 Indian companies by market cap (NSE)
  { sym: 'RELIANCE',   name: 'Reliance Industries',  cls: 'in', yf: 'RELIANCE.NS' },
  { sym: 'HDFCBANK',   name: 'HDFC Bank',            cls: 'in', yf: 'HDFCBANK.NS' },
  { sym: 'TCS',        name: 'Tata Consultancy',     cls: 'in', yf: 'TCS.NS' },
  { sym: 'BHARTIARTL', name: 'Bharti Airtel',        cls: 'in', yf: 'BHARTIARTL.NS' },
  { sym: 'ICICIBANK',  name: 'ICICI Bank',           cls: 'in', yf: 'ICICIBANK.NS' },
  { sym: 'SBIN',       name: 'State Bank of India',  cls: 'in', yf: 'SBIN.NS' },
  { sym: 'INFY',       name: 'Infosys',              cls: 'in', yf: 'INFY.NS' },
  { sym: 'BAJFINANCE', name: 'Bajaj Finance',        cls: 'in', yf: 'BAJFINANCE.NS' },
  { sym: 'HINDUNILVR', name: 'Hindustan Unilever',   cls: 'in', yf: 'HINDUNILVR.NS' },
  { sym: 'ITC',        name: 'ITC',                  cls: 'in', yf: 'ITC.NS' },
  { sym: 'LT',         name: 'Larsen & Toubro',      cls: 'in', yf: 'LT.NS' },
  { sym: 'KOTAKBANK',  name: 'Kotak Mahindra Bank',  cls: 'in', yf: 'KOTAKBANK.NS' },
  { sym: 'HCLTECH',    name: 'HCL Technologies',     cls: 'in', yf: 'HCLTECH.NS' },
  { sym: 'SUNPHARMA',  name: 'Sun Pharma',           cls: 'in', yf: 'SUNPHARMA.NS' },
  { sym: 'MARUTI',     name: 'Maruti Suzuki',        cls: 'in', yf: 'MARUTI.NS' },
  { sym: 'M&M',        name: 'Mahindra & Mahindra',  cls: 'in', yf: 'M&M.NS' },
  { sym: 'AXISBANK',   name: 'Axis Bank',            cls: 'in', yf: 'AXISBANK.NS' },
  { sym: 'ULTRACEMCO', name: 'UltraTech Cement',     cls: 'in', yf: 'ULTRACEMCO.NS' },
  { sym: 'NTPC',       name: 'NTPC',                 cls: 'in', yf: 'NTPC.NS' },
  { sym: 'TITAN',      name: 'Titan Company',        cls: 'in', yf: 'TITAN.NS' },

  // Top 5 US
  { sym: 'NVDA',  name: 'NVIDIA',    cls: 'us', yf: 'NVDA' },
  { sym: 'AAPL',  name: 'Apple',     cls: 'us', yf: 'AAPL' },
  { sym: 'MSFT',  name: 'Microsoft', cls: 'us', yf: 'MSFT' },
  { sym: 'GOOGL', name: 'Alphabet',  cls: 'us', yf: 'GOOGL' },
  { sym: 'TSLA',  name: 'Tesla',     cls: 'us', yf: 'TSLA' },
];

export const BY_SYM = Object.fromEntries(ASSETS.map(a => [a.sym, a]));
