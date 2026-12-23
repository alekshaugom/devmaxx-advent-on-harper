# North Pole Stock Exchange · Day 29

Open the exchange from Santa’s Bank or Chimney Drop in the same browser. Each visitor uses the Day 15 HttpOnly wallet cookie. There are no separate game grants, free shares or daily resets. Clearing cookies loses access. Shares have no financial value. This independent companion uses the [Devmaxx theme](https://www.devmaxx.dev/advent/day/29) available December 23, before the detailed prompt opened.

## Trade and settle

Enter a quantity to suggest the limit needed across visible offers. Selecting a book level or editing a limit locks your price. A preview estimates matched and waiting shares, and the receipt confirms the actual fills.

Select the cheapest ask and buy two shares at that price. When the first offer has one share and there is no other seller at the same price, one fills and one waits. Inspect the receipt, check the reserved balance, then cancel the remainder. Sell to the highest bidder to credit the bank.

Best price wins, then server arrival order. Each fill uses the resting order’s price. Crossed self-orders are rejected. There is no borrowing or short selling. An account can have 12 open orders, each for 1–100 shares. The account version prevents duplicate changes across retries and competing tabs. Only the latest successful receipt is replayable. If a response is lost, inspect the book and personal trades before submitting a new ticket.

Day 29 uses advent_day29.ExchangePrices for its rolling data. To commit spending and ownership together, Santa’s Bank keeps the shared book and per-player activity in private advent_day15.ChristmasExchange alongside ChristmasWallet. West forwards market requests to Central after checking the origin. Only Central writes exchange records and refreshes daily prices. The book and price locks are node-scoped there. One transaction locks the exchange first, then the affected bank records using the same cluster locks as other wallet writers. If Central is offline, trading pauses. Open bids remove their remaining limit cost from the spendable wallet. The book retains only the collateral. Fills pay sellers, and cancellation returns unused cash. Open asks reserve shares. The bank reconciles one cumulative exchange journal per wallet including net holds. The portfolio and leaderboard use the most recent game fill since the last reference update, or the scaled close if there is no new trade. The chart and company tiles always show the daily reference. Rankings omit private bank balances.

## Where the charts come from

The [Taiwan Stock Exchange daily feed](https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL) is [open government data](https://data.gov.tw/en/datasets/11549) provided by the Securities and Futures Bureau, Financial Supervisory Commission, Taiwan, under [Open Government Data License 1.0](https://data.gov.tw/en/license). The 31 opening dates use [archived daily snapshots](https://github.com/u159753123-G/codex-taiwan-market-data) of that feed. Each line in lib/seed.js identifies the source commit for data/market/codex_stock_prices_latest.json. The date is the individual TWSE tradeDate. All six December 22 closes were checked against the official API.

| Game | TWSE company | Base SB |
| --- | --- | ---: |
| SNTA | 2912 President Chain Store | 42.50 |
| SLGH | 2603 Evergreen Marine | 27.30 |
| ELF | 2317 Hon Hai | 16.80 |
| SBNK | 2882 Cathay Financial | 61.10 |
| RDLF | 2207 Hotai Motor | 35.20 |
| NPDR | 2330 TSMC | 20.90 |

Each game reference equals the base multiplied by the ratio of that day’s unadjusted close to the December 22, 2026 close, rounded to SB cents with a 0.30 SB floor. Charts show observed closes in 7 or 30 calendar days through the latest observation. Trading sessions are equally spaced. The change compares the last two observations. Scrub the line to read individual dates. Player trades use the matching engine and appear in the separate trade list. Automated quotes start three cents either side and step out by five cents. A new close replaces elf orders and can fill outstanding player orders.

## Free cluster budget

The first visit per daily interval beginning at 10:00 UTC claims a refresh under a lock. The fixed URL is fetched outside the transaction, once for all six companies. No visitors means no requests. Missing dates are skipped, including holidays, failed requests and inactive days. Old or incomplete responses cannot replace the last complete date. Keep 31 rows, eight trades per ticker and eight per player, one retry receipt and one net bank journal. Visible tabs poll every ten seconds. A revision check skips the full book on unchanged polls.

Measured JSON payloads, excluding database indexes, replication, HTTP overhead and the existing wallet records, were 1,599 bytes for closes and 18 bytes for an unchanged poll. In a local fixture with 100 players each making eight one-share trades, the shared book was 23,444 bytes and the exchange table totaled 131,512 bytes. Open orders and multi-fill receipts increase these amounts. Matching still serializes on a single book. No Fabric load or storage guarantee has been established.

## Verify

Run `npm test`, then use the [repository instructions](../../AGENTS.md) to start Harper and run `npm run test:integration`. The integration check submits a duplicate buy concurrently and checks the bank before and after cancellation.

The direct link works before the calendar unlocks at midnight Denver time on December 29. The public Bank operator tab shows up to 100 anonymous movements from the last 24 hours. Personal statements need only the wallet cookie.

## Portfolio and receipts

Santa’s Bank shows all personal movements, separate banking and stock filters, and a Stocks owned tab. While visible, the holdings tab checks the same portfolio revision every ten seconds. The response contains only the current wallet’s holdings. The gain or loss compares their market value with their weighted average purchase cost. Partial sales preserve the average. A closed position resets it. Older positions show a dash if the retained trade history cannot establish the original cost.

My portfolio shows owned shares, pending orders, the latest eight fills and the leaderboard. Each owned stock has Buy more and Sell actions. The inline ticket starts with one share at the current best opposite price. Sell is limited to shares that are not already reserved. The receipt opens My transactions at the bank. A bid debits available money when placed. Fills from existing holds show zero additional debit. The All traders list includes other players. An open bid reduces available cash before it becomes a holding.

## Ten-second checks

A visible exchange tab makes six automatic checks per minute. The check time and last trade timestamp are separate. When nothing changes, the handler reads the cached closes, book revision and wallet, skipping book deserialization and writes. A daily refresh or a new portfolio can still cause a write. A test of 100 unchanged HTTP checks with 10 concurrent clients on the in-memory preview measured 2.5 ms median and 3.9 ms p95. This excludes Harper, replication and internet latency. With 100 visible tabs, expect approximately 10 checks per second plus presence, trades and other apps. The hub limits exchange requests to 1,800/minute per worker and 120/minute per client, including manual actions.

Day 20 Pulse shows trade commands in its feed and groups background checks into separate regional counters.
