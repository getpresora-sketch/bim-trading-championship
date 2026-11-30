# BIM Trading Championship

A paper-trading game for BIM Trichy. Every player starts with ₹10,00,000 of virtual money and trades 35 assets at live prices. Profit and loss come from real market moves.

- **Login:** a code is emailed to the player's `@bim.edu` address. Any other email domain is rejected by the database itself.
- **Identity:** on first login the player enters a roll number. The app looks up their name from the BIM roster (batch 42 and 43, 291 students) and asks them to confirm it. One wallet per roll number.
- **Assets:** 10 crypto (BTC, ETH, XRP, BNB, SOL, DOGE, TRX, ADA, LINK, AVAX), the top 20 NSE companies and 5 US stocks (NVDA, AAPL, MSFT, GOOGL, TSLA). Edit `lib/assets.js` to change the list.
- **Rules:** spot only. No leverage, short selling, fees or limit orders. NSE stocks trade in whole shares during NSE hours. US stocks allow fractional quantities during US hours, and their prices are converted to ₹ at the live USD/INR rate. Crypto trades 24×7.
- **Fair prices:** the server fetches the price at the moment of the trade. The browser never sends a price, so nobody can fake one.
- **Leaderboard:** the top 10 by profit (cash + holdings at live prices − ₹10 lakh). Each player also sees their own rank.

Prices come from CoinGecko for crypto in INR and from the Yahoo Finance chart API for stocks and USD/INR. Both are free and need no key.

## Files

```
index.html               the whole frontend
api/                     Vercel serverless functions
  config.js  prices.js  me.js  register.js  trade.js  leaderboard.js
lib/assets.js            the tradable list and starting cash
lib/prices.js            live price fetching + caching
lib/server.js            Supabase admin client, auth helpers
supabase/schema.sql      tables, security rules, @bim.edu lock, trade function
supabase/roster_seed.sql 291 roll numbers → names from your two sheets
```

## Setup (about 30 minutes)

### 1. Supabase (database + email login)

1. Create a free project at supabase.com. Pick the **Mumbai** region.
2. Open **SQL Editor**, paste all of `supabase/schema.sql` and run it. Then do the same with `supabase/roster_seed.sql`.
3. Go to **Authentication → Sign In / Providers → Email**. Keep Email enabled and set **Email OTP Length** to `6`.
4. Go to **Authentication → Emails → Templates**. Supabase sends a link by default. To send a code instead, replace the body of both **Magic Link** and **Confirm signup** with:

   ```html
   <h2>BIM Trading Championship</h2>
   <p>Your login code is:</p>
   <h1 style="letter-spacing:6px">{{ .Token }}</h1>
   <p>It expires in 1 hour. If you didn't ask for it, ignore this email.</p>
   ```

   Set both subjects to `Your BIM Trading Championship code`.

### 2. Email sending (required)

Supabase's built-in email only reaches your own project team and sends about 2 emails an hour, so classmates won't get codes unless you add your own SMTP.

1. Sign up at resend.com. Add a domain you own, such as `bimclub.xyz`, and add the DNS records it shows you.
2. Create an API key in Resend.
3. In Supabase, open **Authentication → Emails → SMTP Settings** and turn on custom SMTP:
   - Host `smtp.resend.com`, port `465`, username `resend`, password = your Resend API key
   - Sender email `noreply@bimclub.xyz`, sender name `BIM Trading Championship`
4. In **Authentication → Rate Limits**, raise **emails sent per hour** to about `300`.

Resend's free plan allows 100 emails a day. Players stay logged in after the first code, but launch day could still go past 100 if the whole batch joins at once. If you expect that, use Brevo's free SMTP (300 a day) the same way, or pay for one month of Resend.

BIM's Outlook will probably put these emails in Junk at first. The login screen already tells players to check Junk / Spam.

### 3. Vercel (hosting)

1. Push this folder to a GitHub repo.
2. In Vercel, click **Add New → Project**, import the repo and choose Framework Preset **Other**.
3. Add these Environment Variables. The values are under Supabase → Project Settings → API / API Keys.

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | `https://xxxx.supabase.co` |
   | `SUPABASE_ANON_KEY` | the **anon** / **publishable** key |
   | `SUPABASE_SERVICE_ROLE_KEY` | the **service_role** / **secret** key. Keep it secret and never put it in `index.html`. |
   | `COINGECKO_API_KEY` | optional free "Demo" key from coingecko.com, for more reliable crypto prices |

4. Deploy. To use your own domain, add something like `trade.bimclub.xyz` under Settings → Domains and create the CNAME record it shows.
5. Back in Supabase, set **Authentication → URL Configuration → Site URL** to your live URL.

### 4. Test it

Log in with your own `@bim.edu` email, enter roll `43007`, confirm your name, buy some BTC and check the leaderboard.

## Running the competition

Run these in the Supabase SQL Editor:

```sql
-- See everyone
select roll, name, email, cash from players order by roll;

-- Reset one player to ₹10 lakh (deletes their trades)
delete from holdings where user_id = (select user_id from players where roll = 43007);
delete from trades   where user_id = (select user_id from players where roll = 43007);
update players set cash = 1000000 where roll = 43007;

-- Free up a roll number someone registered by mistake
delete from players where roll = 43007;

-- Add a student who's missing from the roster
insert into roster (roll, name, batch) values (43999, 'NEW STUDENT', 43);
```

To end the game, freeze trading by running `revoke execute on function public.execute_trade(uuid,text,text,numeric,numeric) from service_role;`. The leaderboard keeps updating at live prices. If you want final standings that stop moving, take a screenshot of the leaderboard at the deadline.
